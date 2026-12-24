import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentProps } from 'react';
import { forwardRef, useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScreenShell } from '@/components/screen-shell';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/error-message';
import { getSupabaseSetupMessage, isSupabaseConfigured } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

type Mode = 'sign-in' | 'sign-up';

export default function SignInScreen() {
  const { signIn, signUp, signInWithGoogle, setupIssue } = useAuth();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const scrollViewRef = useRef<ScrollView>(null);

  const fieldYPositions = useRef<Record<string, number>>({});
  const cardYPosition = useRef(0);

  const isSignUp = mode === 'sign-up';

  const handleFieldLayout = (name: string, y: number) => {
    fieldYPositions.current[name] = y;
  };

  const scrollToField = (name: string) => {
    const runScroll = () => {
      const fieldY = fieldYPositions.current[name];
      if (typeof fieldY === 'number') {
        const targetY = Math.max(0, cardYPosition.current + fieldY - 20);
        scrollViewRef.current?.scrollTo({
          y: targetY,
          animated: true,
        });
      }
    };

    runScroll();
    setTimeout(runScroll, 80);
    setTimeout(runScroll, 240);
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  async function handleSubmit() {
    const setupMessage = setupIssue ?? getSupabaseSetupMessage();

    if (setupMessage) {
      setFeedback(setupMessage);
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      if (!normalizedEmail || !password) {
        throw new Error('Email and password are required.');
      }

      if (isSignUp) {
        await signUp({ email: normalizedEmail, password });
        return;
      }

      await signIn(normalizedEmail, password);
    } catch (error) {
      console.warn('[auth] sign-in/sign-up failed', error);
      setFeedback(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    const setupMessage = setupIssue ?? getSupabaseSetupMessage();

    if (setupMessage) {
      setFeedback(setupMessage);
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      await signInWithGoogle();
    } catch (error) {
      console.warn('[auth] google sign-in failed', error);
      setFeedback(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenShell edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 44 : 0}>
        <ScrollView
          ref={scrollViewRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[
            styles.scrollContent,
            keyboardVisible && styles.scrollContentKeyboard,
          ]}
          showsVerticalScrollIndicator={false}>
          <View style={[styles.hero, keyboardVisible && styles.heroCompact]}>
            <View style={styles.heroBadge}>
              <Ionicons name="sparkles" size={16} color={theme.colors.accent} />
              <Text style={styles.heroBadgeLabel}>Erudite</Text>
            </View>
            <Text style={[styles.title, keyboardVisible && styles.titleCompact]}>
              {keyboardVisible
                ? isSignUp
                  ? 'Create account'
                  : 'Welcome back'
                : 'Join the conversation on Erudite'}
            </Text>
            {!keyboardVisible ? (
              <Text style={styles.subtitle}>
                Connect with people, share your thoughts, and explore voice spaces.
              </Text>
            ) : null}
          </View>

          <View
            style={styles.card}
            onLayout={(e) => {
              cardYPosition.current = e.nativeEvent.layout.y;
            }}>
            <View style={styles.toggle}>
              {(['sign-in', 'sign-up'] as const).map((value) => {
                const active = value === mode;
                return (
                  <Pressable
                    key={value}
                    onPress={() => setMode(value)}
                    style={({ pressed }) => [
                      styles.toggleButton,
                      active && styles.toggleButtonActive,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={[styles.toggleLabel, active && styles.toggleLabelActive]}>
                      {value === 'sign-in' ? 'Sign in' : 'Create account'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <InputField
              ref={emailRef}
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="name@example.com"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              onLayout={(e) => handleFieldLayout('email', e.nativeEvent.layout.y)}
              onFocus={() => scrollToField('email')}
            />
            <InputField
              ref={passwordRef}
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="At least 6 characters"
              textContentType={isSignUp ? 'newPassword' : 'password'}
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              onLayout={(e) => handleFieldLayout('password', e.nativeEvent.layout.y)}
              onFocus={() => scrollToField('password')}
            />

            {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

            {setupIssue || !isSupabaseConfigured ? (
              <View style={styles.setupCard}>
                <Text style={styles.setupTitle}>Setup required</Text>
                <Text style={styles.setupBody}>{setupIssue ?? getSupabaseSetupMessage()}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submitButton,
                submitting && styles.submitButtonDisabled,
                pressed && !submitting && styles.pressed,
              ]}>
              {submitting ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Text style={styles.submitLabel}>{isSignUp ? 'Create account' : 'Sign in'}</Text>
              )}
            </Pressable>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerLabel}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <Pressable
              onPress={handleGoogle}
              disabled={submitting}
              style={({ pressed }) => [
                styles.googleButton,
                submitting && styles.submitButtonDisabled,
                pressed && !submitting && styles.pressed,
              ]}>
              <Ionicons name="logo-google" size={18} color={theme.colors.text} />
              <Text style={styles.googleLabel}>Continue with Google</Text>
            </Pressable>
          </View>

          <Text style={styles.legalText}>
            By continuing you agree to the{' '}
            <Text style={styles.legalLink} onPress={() => void WebBrowser.openBrowserAsync(TERMS_URL)}>
              Terms
            </Text>{' '}
            and{' '}
            <Text style={styles.legalLink} onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)}>
              Privacy Policy
            </Text>
            .
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenShell>
  );
}

type InputFieldProps = ComponentProps<typeof TextInput> & {
  label: string;
  onLayout?: (e: LayoutChangeEvent) => void;
};

const InputField = forwardRef<TextInput, InputFieldProps>(function InputField(
  { label, onFocus, onBlur, onLayout, ...props },
  ref,
) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.field} onLayout={onLayout}>
      <Text style={[styles.fieldLabel, isFocused && styles.fieldLabelFocused]}>
        {label}
      </Text>
      <TextInput
        ref={ref}
        placeholderTextColor={theme.colors.textMuted}
        style={[styles.input, isFocused && styles.inputFocused]}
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
    </View>
  );
});

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xxl,
    gap: theme.spacing.xl,
  },
  scrollContentKeyboard: {
    justifyContent: 'flex-start',
    paddingTop: theme.spacing.md,
    paddingBottom: 340,
    gap: theme.spacing.md,
  },
  hero: {
    gap: theme.spacing.sm,
  },
  heroCompact: {
    gap: 4,
    marginBottom: -4,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(29,155,240,0.24)',
    backgroundColor: 'rgba(29,155,240,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  heroBadgeLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
  },
  title: {
    ...theme.typeScale.display,
    color: theme.colors.text,
  },
  titleCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    ...theme.typeScale.body,
    color: theme.colors.textSecondary,
    maxWidth: 480,
  },
  card: {
    gap: theme.spacing.md,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.lg,
  },
  toggle: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    padding: 4,
  },
  toggleButton: {
    flex: 1,
    borderRadius: theme.radius.pill,
    paddingVertical: 11,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  toggleLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.textMuted,
  },
  toggleLabelActive: {
    color: theme.colors.text,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  fieldLabelFocused: {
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
  feedback: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
  },
  phoneHint: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    marginTop: -theme.spacing.xs,
  },
  setupCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,212,0,0.26)',
    backgroundColor: 'rgba(255,212,0,0.08)',
    padding: theme.spacing.md,
    gap: 4,
  },
  setupTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  setupBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
  },
  submitButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    marginTop: theme.spacing.xs,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  pressed: {
    opacity: 0.82,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.border,
  },
  dividerLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  googleButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: theme.radius.pill,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  googleLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  legalText: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  legalLink: {
    color: theme.colors.accent,
  },
});
