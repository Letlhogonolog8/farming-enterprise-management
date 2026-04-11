import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import { colors, borderRadius, shadows, spacing, fontSize } from '../lib/theme';

interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'textarea' | 'date';
  placeholder?: string;
  required?: boolean;
  options?: { label: string; value: string }[];
  defaultValue?: string;
}

interface FormModalProps {
  visible: boolean;
  title: string;
  fields: Field[];
  onClose: () => void;
  onSubmit: (data: Record<string, string>) => void;
  submitLabel?: string;
}

export default function FormModal({ visible, title, fields, onClose, onSubmit, submitLabel = 'Save' }: FormModalProps) {
  const buildInitial = () => {
    const initial: Record<string, string> = {};
    fields.forEach(f => { initial[f.key] = f.defaultValue || ''; });
    return initial;
  };

  const [formData, setFormData] = useState<Record<string, string>>(buildInitial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectOpen, setSelectOpen] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setFormData(buildInitial());
      setErrors({});
      setSelectOpen(null);
    }
  }, [visible]);

  const updateField = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors(prev => { const n = { ...prev }; delete n[key]; return n; });
  };

  const handleSubmit = () => {
    const schemaObj: any = {};
    fields.forEach(f => {
      let fieldSchema: any = z.string();
      if (f.required) {
        fieldSchema = fieldSchema.min(1, `${f.label} is required`);
      } else {
        fieldSchema = fieldSchema.optional().or(z.literal(''));
      }
      schemaObj[f.key] = fieldSchema;
    });

    const schema = z.object(schemaObj);
    const result = schema.safeParse(formData);

    if (!result.success) {
      const newErrors: Record<string, string> = {};
      result.error.issues.forEach(issue => {
        newErrors[issue.path[0] as string] = issue.message;
      });
      setErrors(newErrors);
      return;
    }

    onSubmit(formData);
    setErrors({});
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.modal} onPress={e => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {fields.map(field => (
              <View key={field.key} style={styles.fieldGroup}>
                <Text style={styles.label}>
                  {field.label}
                  {field.required && <Text style={styles.required}> *</Text>}
                </Text>

                {field.type === 'select' ? (
                  <View>
                    <TouchableOpacity
                      style={[styles.input, styles.selectInput, errors[field.key] && styles.inputError]}
                      onPress={() => setSelectOpen(selectOpen === field.key ? null : field.key)}
                    >
                      <Text style={formData[field.key] ? styles.selectText : styles.selectPlaceholder}>
                        {field.options?.find(o => o.value === formData[field.key])?.label || field.placeholder || 'Select...'}
                      </Text>
                      <Ionicons name="chevron-down" size={16} color={colors.textTertiary} />
                    </TouchableOpacity>
                    {selectOpen === field.key && (
                      <View style={styles.dropdown}>
                        {field.options?.map(opt => (
                          <TouchableOpacity
                            key={opt.value}
                            style={[styles.dropdownItem, formData[field.key] === opt.value && styles.dropdownItemActive]}
                            onPress={() => { updateField(field.key, opt.value); setSelectOpen(null); }}
                          >
                            <Text style={[styles.dropdownText, formData[field.key] === opt.value && { color: colors.primary }]}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                ) : field.type === 'textarea' ? (
                  <TextInput
                    style={[styles.input, styles.textarea, errors[field.key] && styles.inputError]}
                    placeholder={field.placeholder}
                    placeholderTextColor={colors.textTertiary}
                    value={formData[field.key]}
                    onChangeText={v => updateField(field.key, v)}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                  />
                ) : (
                  <TextInput
                    style={[styles.input, errors[field.key] && styles.inputError]}
                    placeholder={field.placeholder}
                    placeholderTextColor={colors.textTertiary}
                    value={formData[field.key]}
                    onChangeText={v => updateField(field.key, v)}
                    keyboardType={field.type === 'number' ? 'numeric' : 'default'}
                  />
                )}

                {errors[field.key] && (
                  <Text style={styles.errorText}>{errors[field.key]}</Text>
                )}
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
              <Ionicons name="checkmark" size={18} color="#fff" />
              <Text style={styles.submitText}>{submitLabel}</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '85%',
    ...shadows.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
  },
  body: {
    padding: spacing.xl,
  },
  fieldGroup: {
    marginBottom: spacing.lg,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  required: {
    color: colors.error,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  inputError: {
    borderColor: colors.error,
  },
  textarea: {
    height: 100,
  },
  selectInput: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectText: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  selectPlaceholder: {
    fontSize: fontSize.md,
    color: colors.textTertiary,
  },
  dropdown: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    marginTop: 4,
    backgroundColor: colors.surface,
    ...shadows.md,
  },
  dropdownItem: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  dropdownItemActive: {
    backgroundColor: colors.primaryBg,
  },
  dropdownText: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  errorText: {
    fontSize: fontSize.xs,
    color: colors.error,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  submitBtn: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  submitText: {
    fontSize: fontSize.md,
    color: '#fff',
    fontWeight: '600',
  },
});
