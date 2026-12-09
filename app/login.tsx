import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Alert } from '../lib/alert';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';
import { supabase } from '../lib/supabase';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Required', 'Please enter email and password');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } catch (e: any) {
      const msg: string = e.message || '';
      if (msg.toLowerCase().includes('email not confirmed') || msg.toLowerCase().includes('not confirmed')) {
        Alert.alert(
          'Email Not Verified',
          'Please check your inbox and click the confirmation link before signing in.'
        );
      } else if (msg.toLowerCase().includes('invalid login') || msg.toLowerCase().includes('invalid credentials')) {
        Alert.alert('Login Failed', 'Incorrect email or password. Please try again.');
      } else {
        Alert.alert('Login Failed', msg || 'Could not sign in. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    if (!email.trim() || !password.trim() || !fullName.trim()) {
      Alert.alert('Required', 'Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) throw error;

      Alert.alert(
        'Account Created',
        'Your account has been created. Check your email for a confirmation link, then sign in.',
        [{ text: 'OK', onPress: () => setMode('login') }]
      );
    } catch (e: any) {
      const msg: string = e.message || '';
      if (msg.toLowerCase().includes('already registered') || msg.toLowerCase().includes('already exists')) {
        Alert.alert('Account Exists', 'An account with this email already exists. Please sign in instead.', [
          { text: 'Sign In', onPress: () => setMode('login') },
          { text: 'Cancel', style: 'cancel' },
        ]);
      } else {
        Alert.alert('Signup Failed', msg || 'Could not create account. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      Alert.alert('Required', 'Please enter your email address');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      Alert.alert('Email Sent', 'Check your inbox for a password reset link.');
      setMode('login');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.logoIcon}>
            <Ionicons name="leaf" size={32} color="#fff" />
          </View>
          <Text style={styles.logoText}>AgriFarm</Text>
          <Text style={styles.logoSub}>Enterprise Suite</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {mode === 'login' ? 'Welcome Back' : mode === 'signup' ? 'Create Account' : 'Reset Password'}
          </Text>
          <Text style={styles.cardSubtitle}>
            {mode === 'login'
              ? 'Sign in to your enterprise dashboard'
              : mode === 'signup'
                ? 'Request access to your organization'
                : 'Enter your email to receive a reset link'}
          </Text>

          {mode === 'signup' && (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Full Name</Text>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={18} color={colors.textTertiary} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g., James Wilson"
                  placeholderTextColor={colors.textTertiary}
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                />
              </View>
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email Address</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={colors.textTertiary} />
              <TextInput
                style={styles.input}
                placeholder="you@company.com"
                placeholderTextColor={colors.textTertiary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          {mode !== 'reset' && (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputRow}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.textTertiary} />
                <TextInput
                  style={styles.input}
                  placeholder={mode === 'signup' ? 'Min 6 characters' : 'Enter password'}
                  placeholderTextColor={colors.textTertiary}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textTertiary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {mode === 'signup' && (
            <View style={styles.noticeBox}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.info} />
              <Text style={styles.noticeText}>
                Your account will be reviewed by an administrator who will assign you the appropriate access level.
              </Text>
            </View>
          )}

          {mode === 'login' && (
            <TouchableOpacity style={styles.forgotBtn} onPress={() => setMode('reset')}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            onPress={mode === 'login' ? handleLogin : mode === 'signup' ? handleSignup : handleReset}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Ionicons name={mode === 'login' ? 'log-in-outline' : mode === 'signup' ? 'person-add-outline' : 'mail-outline'} size={20} color="#fff" />
                <Text style={styles.submitText}>
                  {mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Request Access' : 'Send Reset Link'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.toggleRow}>
            {mode === 'login' ? (
              <>
                <Text style={styles.toggleText}>Don't have an account?</Text>
                <TouchableOpacity onPress={() => setMode('signup')}>
                  <Text style={styles.toggleLink}> Sign Up</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.toggleText}>Already have an account?</Text>
                <TouchableOpacity onPress={() => setMode('login')}>
                  <Text style={styles.toggleLink}> Sign In</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        <Text style={styles.footer}>AgriFarm Enterprise Suite v1.0</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: spacing.xxxl },
  logoIcon: { width: 64, height: 64, borderRadius: borderRadius.xl, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  logoText: { fontSize: 28, fontWeight: '800', color: '#fff' },
  logoSub: { fontSize: fontSize.sm, color: '#94a3b8', marginTop: 2 },
  card: {
    backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.xxl,
    ...shadows.lg,
  },
  cardTitle: { fontSize: fontSize.xxl, fontWeight: '800', color: colors.text, marginBottom: 4 },
  cardSubtitle: { fontSize: fontSize.sm, color: colors.textTertiary, marginBottom: spacing.xl },
  fieldGroup: { marginBottom: spacing.lg },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.sm },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md, backgroundColor: colors.bg, height: 48,
  },
  input: { flex: 1, fontSize: fontSize.md, color: colors.text, height: 48 },
  noticeBox: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: colors.primaryBg, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.lg,
  },
  noticeText: { flex: 1, fontSize: fontSize.xs, color: colors.textSecondary, lineHeight: 18 },
  forgotBtn: { alignSelf: 'flex-end', marginBottom: spacing.lg, marginTop: -spacing.sm },
  forgotText: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '500' },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: borderRadius.md, paddingVertical: 14,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitText: { fontSize: fontSize.lg, fontWeight: '700', color: '#fff' },
  toggleRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl },
  toggleText: { fontSize: fontSize.sm, color: colors.textTertiary },
  toggleLink: { fontSize: fontSize.sm, color: colors.primary, fontWeight: '700' },
  footer: { textAlign: 'center', color: '#475569', fontSize: fontSize.xs, marginTop: spacing.xxl, marginBottom: spacing.lg },
});
