import { useSignIn, useSignUp } from '@clerk/expo';
import { Ionicons } from '@expo/vector-icons';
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
import { theme } from '@/constants/theme';
import { getClerkSetupMessage, isClerkConfigured } from '@/lib/clerk-config';
import { normalizePhoneNumber } from '@/lib/phone';
import { getSupabaseSetupMessage, isSupabaseConfigured } from '@/lib/supabase';

type Mode = 'sign-in' | 'sign-up';
type Step = 'phone' | 'otp';

function isUnsupportedCountryError(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('unsupported country') ||
    (normalized.includes('country code') && normalized.includes('unknown'))
  );
}

function getClerkErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'errors' in error) {
    const clerkErrors = (error as { errors?: Array<{ message?: string }> }).errors;
    const message = clerkErrors?.[0]?.message;
    if (message) {
      if (isUnsupportedCountryError(message)) {
        return getUnsupportedCountryMessage();
      }
      return message;
    }
  }

  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: string }).message;
    if (message) {
      if (isUnsupportedCountryError(message)) {
        return getUnsupportedCountryMessage();
      }
      return message;
    }
  }

  if (error instanceof Error) {
    if (isUnsupportedCountryError(error.message)) {
      return getUnsupportedCountryMessage();
    }
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}

function getUnsupportedCountryMessage() {
  return (
    'SMS is not enabled for this country in Clerk yet. Open Clerk Dashboard → SMS → Settings, ' +
    'enable your country (e.g. India +91), or enable all countries. Then try again.'
  );
}

function throwIfClerkError(result: { error: unknown }) {
  if (result.error) {
    throw result.error;
  }
}

function getClerkFieldError(
  fields: Record<string, { message?: string } | undefined>,
  keys: string[],
) {
  for (const key of keys) {
    const message = fields[key]?.message;
    if (message) {
      return message;
    }
  }

  return null;
}

export default function SignInScreen() {
  const { signIn, errors: signInErrors, fetchStatus: signInStatus } = useSignIn();
  const { signUp, errors: signUpErrors, fetchStatus: signUpStatus } = useSignUp();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [step, setStep] = useState<Step>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const usernameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const otpRef = useRef<TextInput>(null);
  const scrollViewRef = useRef<ScrollView>(null);

  const fieldYPositions = useRef<Record<string, number>>({});
  const cardYPosition = useRef(0);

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

  const isSignUp = mode === 'sign-up';
  const isOtpStep = step === 'otp';
  const isSubmitting =
    signInStatus === 'fetching' || signUpStatus === 'fetching';
  const clerkErrors = isSignUp ? signUpErrors : signInErrors;

  function resetFlow(nextMode: Mode) {
    setMode(nextMode);
    setStep('phone');
    setOtp('');
    setFeedback(null);
  }

  async function handleSendOtp() {
    const setupMessage = getClerkSetupMessage() ?? getSupabaseSetupMessage();

    if (setupMessage) {
      setFeedback(setupMessage);
      return;
    }

    const normalized = normalizePhoneNumber(phoneNumber);

    if (!normalized) {
      setFeedback('Enter a valid phone number with your country code.');
      return;
    }

    if (isSignUp) {
      if (!fullName.trim() || !username.trim()) {
        setFeedback('Name and username are required to create your profile.');
        return;
      }
    }

    setFeedback(null);

    try {
      if (isSignUp) {
        throwIfClerkError(
          await signUp.create({
            phoneNumber: normalized,
            username: username.trim().replace(/^@+/, ''),
            firstName: fullName.trim().split(' ')[0] ?? fullName.trim(),
            lastName: fullName.trim().split(' ').slice(1).join(' ') || undefined,
            unsafeMetadata: {
              username: username.trim().replace(/^@+/, ''),
            },
          }),
        );

        throwIfClerkError(await signUp.verifications.sendPhoneCode());
      } else {
        throwIfClerkError(await signIn.phoneCode.sendCode({ phoneNumber: normalized }));
      }

      setNormalizedPhone(normalized);
      setStep('otp');
      setFeedback(`We sent a verification code to ${normalized}.`);
    } catch (error) {
      setFeedback(getClerkErrorMessage(error));
    }
  }

  async function finalizeAuth() {
    if (isSignUp) {
      if (signUp.status !== 'complete') {
        throw new Error('Sign-up is not complete yet. Check the code and try again.');
      }

      throwIfClerkError(
        await signUp.finalize({
          navigate: () => undefined,
        }),
      );
      return;
    }

    if (signIn.status !== 'complete') {
      throw new Error('Sign-in is not complete yet. Check the code and try again.');
    }

    throwIfClerkError(
      await signIn.finalize({
        navigate: () => undefined,
      }),
    );
  }

  async function handleVerifyOtp() {
    const setupMessage = getClerkSetupMessage() ?? getSupabaseSetupMessage();

    if (setupMessage) {
      setFeedback(setupMessage);
      return;
    }

    if (!normalizedPhone) {
      setFeedback('Enter your phone number again to request a new code.');
      setStep('phone');
      return;
    }

    const trimmedOtp = otp.trim();

    if (trimmedOtp.length < 4) {
      setFeedback('Enter the verification code from your SMS message.');
      return;
    }

    setFeedback(null);

    try {
      if (isSignUp) {
        throwIfClerkError(
          await signUp.verifications.verifyPhoneCode({ code: trimmedOtp }),
        );
      } else {
        throwIfClerkError(await signIn.phoneCode.verifyCode({ code: trimmedOtp }));
      }

      await finalizeAuth();
    } catch (error) {
      setFeedback(getClerkErrorMessage(error));
    }
  }

  async function handleResendOtp() {
    if (!normalizedPhone) {
      setStep('phone');
      return;
    }

    setFeedback(null);

    try {
      if (isSignUp) {
        throwIfClerkError(await signUp.verifications.sendPhoneCode());
      } else {
        throwIfClerkError(await signIn.phoneCode.sendCode({ phoneNumber: normalizedPhone }));
      }

      setFeedback(`A new verification code was sent to ${normalizedPhone}.`);
    } catch (error) {
      setFeedback(getClerkErrorMessage(error));
    }
  }

  const fieldError = (() => {
    const message = getClerkFieldError(
      clerkErrors.fields as unknown as Record<string, { message?: string } | undefined>,
      isSignUp
        ? ['code', 'phoneNumber', 'username', 'firstName']
        : ['code', 'phoneNumber', 'identifier'],
    );

    if (message && isUnsupportedCountryError(message)) {
      return getUnsupportedCountryMessage();
    }

    return message;
  })();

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
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.colors.accent} />
              <Text style={styles.heroBadgeLabel}>Clerk Messaging</Text>
            </View>
            <Text style={[styles.title, keyboardVisible && styles.titleCompact]}>
              {keyboardVisible
                ? isOtpStep
                  ? 'Enter verification code'
                  : isSignUp
                    ? 'Create account'
                    : 'Sign in'
                : 'Private threads, contact matching, and real-time delivery.'}
            </Text>
            {!keyboardVisible ? (
              <Text style={styles.subtitle}>
                Sign in with your phone number using Clerk to unlock messaging, contact sync, and secure media uploads.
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
                    onPress={() => resetFlow(value)}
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

            {isSignUp && !isOtpStep ? (
              <>
                <InputField
                  label="Full name"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  autoCorrect={false}
                  placeholder="Your full name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => usernameRef.current?.focus()}
                  onLayout={(e) => handleFieldLayout('fullName', e.nativeEvent.layout.y)}
                  onFocus={() => scrollToField('fullName')}
                />
                <InputField
                  ref={usernameRef}
                  label="Username"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="@erudite"
                  textContentType="username"
                  returnKeyType="next"
                  onSubmitEditing={() => phoneRef.current?.focus()}
                  onLayout={(e) => handleFieldLayout('username', e.nativeEvent.layout.y)}
                  onFocus={() => scrollToField('username')}
                />
              </>
            ) : null}

            {!isOtpStep ? (
              <>
                <InputField
                  ref={phoneRef}
                  label="Phone number"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="+91 76240 25593"
                  textContentType="telephoneNumber"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSendOtp()}
                  onLayout={(e) => handleFieldLayout('phoneNumber', e.nativeEvent.layout.y)}
                  onFocus={() => scrollToField('phoneNumber')}
                />
                <Text style={styles.phoneHint}>
                  Include your country code (E.164), e.g. +91 for India, +1 for US.
                </Text>
              </>
            ) : (
              <>
                <View style={styles.otpHeader}>
                  <Text style={styles.otpTitle}>Enter verification code</Text>
                  <Text style={styles.otpBody}>
                    We sent a 6-digit code to {normalizedPhone || phoneNumber}.
                  </Text>
                </View>
                <InputField
                  ref={otpRef}
                  label="Verification code"
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  placeholder="123456"
                  maxLength={6}
                  autoComplete="sms-otp"
                  textContentType="oneTimeCode"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleVerifyOtp()}
                  onLayout={(e) => handleFieldLayout('otp', e.nativeEvent.layout.y)}
                  onFocus={() => scrollToField('otp')}
                />
                <View style={styles.otpActions}>
                  <Pressable
                    onPress={() => {
                      setStep('phone');
                      setOtp('');
                      setFeedback(null);
                    }}
                    style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                    <Text style={styles.linkButtonLabel}>Change number</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleResendOtp()}
                    disabled={isSubmitting}
                    style={({ pressed }) => [
                      styles.linkButton,
                      isSubmitting && styles.linkButtonDisabled,
                      pressed && !isSubmitting && styles.pressed,
                    ]}>
                    <Text style={styles.linkButtonLabel}>Resend code</Text>
                  </Pressable>
                </View>
              </>
            )}

            {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
            {fieldError ? <Text style={styles.feedback}>{fieldError}</Text> : null}

            {!isClerkConfigured || !isSupabaseConfigured ? (
              <View style={styles.setupCard}>
                <Text style={styles.setupTitle}>Setup required</Text>
                <Text style={styles.setupBody}>
                  {getClerkSetupMessage() ?? getSupabaseSetupMessage()}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void (isOtpStep ? handleVerifyOtp() : handleSendOtp())}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.submitButton,
                isSubmitting && styles.submitButtonDisabled,
                pressed && !isSubmitting && styles.pressed,
              ]}>
              {isSubmitting ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Text style={styles.submitLabel}>
                  {isOtpStep ? 'Verify and continue' : 'Send verification code'}
                </Text>
              )}
            </Pressable>

            <View nativeID="clerk-captcha" />
          </View>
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
  otpHeader: {
    gap: 4,
  },
  otpTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  otpBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
  },
  otpActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  linkButton: {
    paddingVertical: 4,
  },
  linkButtonDisabled: {
    opacity: 0.6,
  },
  linkButtonLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.accent,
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
});
