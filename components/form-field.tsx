import type { ComponentProps } from 'react';
import { forwardRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { theme } from '@/constants/theme';

type FormFieldProps = ComponentProps<typeof TextInput> & {
  label: string;
  hint?: string | null;
};

export const FormField = forwardRef<TextInput, FormFieldProps>(function FormField(
  { label, hint, onFocus, onBlur, style, ...props },
  ref,
) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={[styles.label, isFocused && styles.labelFocused]}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={theme.colors.textMuted}
        style={[styles.input, isFocused && styles.inputFocused, style]}
        selectionColor={theme.colors.accent}
        cursorColor={theme.colors.accent}
        keyboardAppearance="dark"
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  label: {
    ...theme.typeScale.caption,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  labelFocused: {
    color: theme.colors.accent,
  },
  input: {
    fontSize: theme.typeScale.body.fontSize,
    fontWeight: theme.typeScale.body.fontWeight,
    color: theme.colors.text,
    borderRadius: theme.radius.lg,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 14 : 12,
    minHeight: 50,
  },
  inputFocused: {
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.surfaceAlt,
  },
  hint: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
});
