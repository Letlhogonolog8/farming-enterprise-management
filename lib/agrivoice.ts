// AgriVoice AI - Phase 1 (maize Farmer-to-Expert loop): data access and shared types.
// Server side: supabase_agrivoice.sql and supabase/functions/crop-diagnose.
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';

export const CROP_PHOTO_BUCKET = 'crop-photos';
export const MAX_PHOTOS = 3;
const MAX_PHOTO_SIDE = 1280;

// Keep in sync with supabase/functions/crop-diagnose/analysis.ts and the growth_stage check in SQL.
export const MAIZE_STAGES = [
  { key: 'seedling', label: 'Seedling', hint: 'First few leaves' },
  { key: 'vegetative', label: 'Knee-high', hint: 'No tassel yet' },
  { key: 'tasselling', label: 'Tasselling', hint: 'Tassel showing' },
  { key: 'silking', label: 'Silking', hint: 'Cobs forming' },
  { key: 'grain_fill', label: 'Grain filling', hint: 'Kernels filling' },
  { key: 'mature', label: 'Mature', hint: 'Drying down' },
] as const;
export type MaizeStage = (typeof MAIZE_STAGES)[number]['key'];

export const MAIZE_CONDITIONS = [
  'Fall armyworm',
  'Maize stalk borer',
  'Northern corn leaf blight',
  'Grey leaf spot',
  'Common rust',
  'Maize streak virus',
  'Nitrogen deficiency',
  'Drought or heat stress',
] as const;

export type CropReportStatus = 'submitted' | 'ai_analysed' | 'awaiting_expert' | 'needs_info' | 'verified';
export type AiAssessment = 'agrees' | 'partly' | 'disagrees';

export interface PossibleCause {
  name: string;
  type: 'pest' | 'disease' | 'nutrient' | 'weather' | 'unclear';
  whyItFits: string;
  howToConfirm: string;
}

export interface CropAnalysis {
  summary: string;
  cropCheck: 'maize' | 'not_maize' | 'unclear';
  photoQuality: 'good' | 'poor';
  possibleCauses: PossibleCause[];
  followUpQuestions: string[];
  nextSteps: string[];
  urgency: 'low' | 'medium' | 'high';
  recommendExpert: boolean;
  expertReason: string;
  /** Farmer-facing text in the farmer's language, written from the English above. Officers read the English. */
  translation?: CropTranslation;
}

export interface CropTranslation {
  language: string;
  by: 'google' | 'ai';
  summary: string;
  possibleCauses: { whyItFits: string; howToConfirm: string }[];
  followUpQuestions: string[];
  nextSteps: string[];
  expertReason: string;
}

export interface CropReport {
  id: string;
  status: CropReportStatus;
  crop: string;
  growth_stage: MaizeStage | null;
  description: string;
  photo_paths: string[];
  ai_result: CropAnalysis | null;
  farmer_note: string | null;
  escalated_at: string | null;
  expert_diagnosis: string | null;
  expert_notes: string | null;
  expert_ai_assessment: AiAssessment | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface ExpertCase extends CropReport {
  farm_name: string | null;
  farm_location: string | null;
  reporter_name: string | null;
  reporter_phone: string | null;
}

export const stageLabel = (key: string | null | undefined) =>
  MAIZE_STAGES.find((s) => s.key === key)?.label ?? 'Stage not given';

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
const SETUP_MESSAGE =
  'AgriVoice is not set up on the server yet. Ask your administrator to run supabase_agrivoice.sql in Supabase.';

function toError(e: any): Error {
  const message: string = e?.message ?? String(e);
  const lower = message.toLowerCase();
  const missingSetup =
    lower.includes('bucket not found') ||
    ['PGRST202', 'PGRST205', '42P01', '42883'].includes(e?.code) ||
    (lower.includes('crop_report') && (lower.includes('does not exist') || lower.includes('schema cache')));
  return new Error(missingSetup ? SETUP_MESSAGE : message || 'Something went wrong. Please try again.');
}

// ---------------------------------------------------------------------------
// Farmer
// ---------------------------------------------------------------------------

/** Shrinks and re-encodes a photo so uploads stay small on rural data connections. */
export async function preparePhoto(uri: string, width?: number, height?: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (width && height && Math.max(width, height) > MAX_PHOTO_SIDE) {
    context.resize(width >= height ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Uploads the photos and creates the report. farm_id and reported_by are filled in by the database. */
export async function createCropReport(input: {
  photoUris: string[];
  growthStage: MaizeStage | null;
  description: string;
}): Promise<CropReport> {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user.id;
  if (!userId) throw new Error('Please sign in again.');

  const id = Crypto.randomUUID();
  const photoPaths: string[] = [];
  for (const [index, uri] of input.photoUris.entries()) {
    const path = `${userId}/${id}/${index + 1}.jpg`;
    const body = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase.storage.from(CROP_PHOTO_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw toError(error);
    photoPaths.push(path);
  }

  const { data, error } = await supabase
    .from('crop_reports')
    .insert({ id, growth_stage: input.growthStage, description: input.description.trim(), photo_paths: photoPaths })
    .select()
    .single();
  if (error) throw toError(error);
  return data as CropReport;
}

/**
 * Runs the AI check, with the farmer-facing text in `language` where that is set up.
 * `notice` explains when the answer is in English instead. Throws with a farmer-readable message on failure.
 */
export async function analyseCropReport(reportId: string, language = 'en'): Promise<{ analysis: CropAnalysis; notice: string | null }> {
  const data = await invokeAiFunction<{ analysis: CropAnalysis; notice?: string | null }>('crop-diagnose', { reportId, language });
  return { analysis: data.analysis, notice: data.notice ?? null };
}

/** Translates an existing AI answer into `language` (saved on the report). */
export async function translateCropReport(reportId: string, language: string): Promise<CropAnalysis> {
  const data = await invokeAiFunction<{ analysis: CropAnalysis }>('crop-diagnose', { reportId, language, mode: 'translate' });
  return data.analysis;
}

/** Rejects with `message` when `work` has not finished after `ms`. */
export function withTimeLimit<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/**
 * Calls one of the AI edge functions as the signed-in user. Throws with a farmer-readable message on failure.
 * React Native sets no network time limit on Android, so without `timeoutMs` a stalled connection waits forever.
 * The default is long because a photo check may wait out a busy AI service and then translate the answer.
 */
export async function invokeAiFunction<T>(
  name: string,
  body: Record<string, unknown> | ArrayBuffer | null,
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 120_000;
  const { data, error } = await withTimeLimit(
    supabase.functions.invoke(name, {
      method: options.method ?? 'POST',
      headers: options.headers,
      timeout: timeoutMs + 500, // cancels the request itself, just after the message below is shown
      ...(body === null ? {} : { body }),
    }),
    timeoutMs,
    'The AI service took too long to answer. Check your internet connection and try again.',
  );
  if (!error) return data as T;

  const response: Response | undefined = (error as any).context;
  if (!response || typeof response.json !== 'function') {
    throw new Error('Could not reach the AI service. Check your internet connection and try again.');
  }
  let message = '';
  try {
    message = (await response.json())?.error ?? '';
  } catch {
    // no JSON body
  }
  if (!message && response.status === 404) {
    throw new Error(`The AI check is not deployed yet. Ask your administrator to deploy the ${name} function.`);
  }
  if (message.toLowerCase().includes('not configured')) {
    throw new Error('The AI service is not configured yet. Ask your administrator to set up the AI key.');
  }
  throw new Error(message || `The AI check failed (error ${response.status}). Please try again.`);
}

export async function escalateCropReport(reportId: string, note: string): Promise<CropReport> {
  const { data, error } = await supabase.rpc('escalate_crop_report', {
    p_report_id: reportId,
    p_note: note.trim() || null,
  });
  if (error) throw toError(error);
  return data as CropReport;
}

export async function listCropReports(limit = 20): Promise<CropReport[]> {
  const { data, error } = await supabase
    .from('crop_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw toError(error);
  return (data ?? []) as CropReport[];
}

async function countReports(status?: CropReportStatus, aiAssessment?: AiAssessment | 'any'): Promise<number> {
  let query = supabase.from('crop_reports').select('id', { count: 'exact', head: true });
  if (status) query = query.eq('status', status);
  if (aiAssessment === 'any') query = query.not('expert_ai_assessment', 'is', null);
  else if (aiAssessment) query = query.eq('expert_ai_assessment', aiAssessment);
  const { count, error } = await query;
  if (error) throw toError(error);
  return count ?? 0;
}

export interface CropReportCounts {
  total: number;
  awaitingExpert: number;
  needsInfo: number;
  verified: number;
}

/** How many of the farm's maize reports there are, and how far they have come. */
export async function countCropReports(): Promise<CropReportCounts> {
  const [total, awaitingExpert, needsInfo, verified] = await Promise.all([
    countReports(), countReports('awaiting_expert'), countReports('needs_info'), countReports('verified'),
  ]);
  return { total, awaitingExpert, needsInfo, verified };
}

/** One line that says what a report is about: the officer's diagnosis, else the first AI suggestion. */
export function reportHeadline(r: CropReport): string {
  if (r.expert_diagnosis) return r.expert_diagnosis;
  const top = r.ai_result?.possibleCauses?.[0];
  if (!top) return 'Not checked yet';
  return top.type === 'unclear' ? 'Unclear - needs an expert' : `Possibly ${top.name}`;
}

/** Photos are private: fetch short-lived links for display. */
export async function getPhotoUrls(paths: string[]): Promise<string[]> {
  if (paths.length === 0) return [];
  const { data, error } = await supabase.storage.from(CROP_PHOTO_BUCKET).createSignedUrls(paths, 3600);
  if (error) throw toError(error);
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => !!u);
}

// ---------------------------------------------------------------------------
// Extension officer
// ---------------------------------------------------------------------------
export async function loadExpertCases(status: 'awaiting_expert' | 'needs_info' | 'verified'): Promise<ExpertCase[]> {
  const { data, error } = await supabase.rpc('expert_case_queue', { p_status: status });
  if (error) throw toError(error);
  return (data ?? []) as ExpertCase[];
}

export interface ExpertCaseCounts {
  toReview: number;
  waitingForFarmer: number;
  verified: number;
  /** Cases where an officer rated the AI suggestion, and how many of those they rated as right. */
  aiRated: number;
  aiRight: number;
}

export async function countExpertCases(): Promise<ExpertCaseCounts> {
  const [toReview, waitingForFarmer, verified, aiRated, aiRight] = await Promise.all([
    countReports('awaiting_expert'), countReports('needs_info'), countReports('verified'),
    countReports(undefined, 'any'), countReports(undefined, 'agrees'),
  ]);
  return { toReview, waitingForFarmer, verified, aiRated, aiRight };
}

export async function reviewCropReport(input: {
  reportId: string;
  decision: 'verified' | 'needs_info';
  diagnosis?: string;
  notes?: string;
  aiAssessment?: AiAssessment | null;
}): Promise<CropReport> {
  const { data, error } = await supabase.rpc('review_crop_report', {
    p_report_id: input.reportId,
    p_decision: input.decision,
    p_diagnosis: input.diagnosis?.trim() || null,
    p_notes: input.notes?.trim() || null,
    p_ai_assessment: input.aiAssessment ?? null,
  });
  if (error) throw toError(error);
  return data as CropReport;
}
