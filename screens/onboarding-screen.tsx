import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { FormField } from '@/components/form-field';
import { ScreenShell } from '@/components/screen-shell';
import { MIN_AGE, PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/error-message';
import { USERNAME_MAX_LENGTH } from '@/lib/username';

export default function OnboardingScreen() {
  const { profile, completeOnboarding, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [confirmedAge, setConfirmedAge] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const usernameRef = useRef<TextInput>(null);

  const canContinue = acceptedTerms && confirmedAge && !submitting;

  async function handleContinue() {
    if (!canContinue) {
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      await completeOnboarding({ fullName, username });
    } catch (error) {
      setFeedback(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenShell>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={styles.title}>Set up your profile</Text>
            <Text style={styles.subtitle}>
              This is how people will find and recognise you on Erudite. You can change it later.
            </Text>
          </View>

          <View style={styles.card}>
            <FormField
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              autoCorrect={false}
              placeholder="Your name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => usernameRef.current?.focus()}
            />
            <FormField
              ref={usernameRef}
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="username"
              textContentType="username"
              maxLength={USERNAME_MAX_LENGTH + 1}
              hint="Letters, numbers and underscores."
              returnKeyType="done"
            />

            <CheckRow checked={acceptedTerms} onToggle={() => setAcceptedTerms((value) => !value)}>
              I agree to the{' '}
              <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(TERMS_URL)}>
                Terms
              </Text>{' '}
              and{' '}
              <Text style={styles.link} onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)}>
                Privacy Policy
              </Text>
            </CheckRow>

            <CheckRow checked={confirmedAge} onToggle={() => setConfirmedAge((value) => !value)}>
              I am {MIN_AGE} or older
            </CheckRow>

            {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

            <Pressable
              onPress={handleContinue}
              disabled={!canContinue}
              style={({ pressed }) => [
                styles.primaryButton,
                !canContinue && styles.buttonDisabled,
                pressed && canContinue && styles.pressed,
              ]}>
              {submitting ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Text style={styles.primaryLabel}>Continue</Text>
              )}
            </Pressable>
          </View>

          <Pressable
            onPress={() => void signOut().catch((error) => setFeedback(getErrorMessage(error)))}
            style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
            <Text style={styles.signOutLabel}>Sign out</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenShell>
  );
}

function CheckRow({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={styles.checkRow}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked ? <Ionicons name="checkmark" size={14} color={theme.colors.white} /> : null}
      </View>
      <Text style={styles.checkLabel}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xxl,
    gap: theme.spacing.xl,
  },
  header: {
    gap: theme.spacing.xs,
  },
  title: {
    ...theme.typeScale.title,
    color: theme.colors.text,
  },
  subtitle: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
  },
  card: {
    gap: theme.spacing.md,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.lg,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: theme.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  checkLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.text,
    flex: 1,
  },
  link: {
    color: theme.colors.accent,
  },
  feedback: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
  },
  primaryButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
  },
  primaryLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  signOut: {
    alignSelf: 'center',
    padding: theme.spacing.sm,
  },
  signOutLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  pressed: {
    opacity: 0.82,
  },
});
