// Email + password sign-in via Clerk. Uses the same Clerk instance as the web app,
// so existing accounts work as-is.
//
// Second step: Clerk can answer `needs_second_factor`, e.g. an emailed code when
// signing in from a new device, or the account's two-step verification (SMS,
// authenticator app, backup code). We then show a code screen and finish with
// attemptSecondFactor.
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { colors, fonts, radius, spacing } from '@/theme';

type SecondFactorStrategy = 'email_code' | 'phone_code' | 'totp' | 'backup_code';

export default function SignInScreen() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Second-factor step: which strategy Clerk is asking for, and where the code went.
  const [secondFactor, setSecondFactor] = useState<SecondFactorStrategy | null>(null);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const finish = async (sessionId: string | null) => {
    await setActive!({ session: sessionId });
    router.replace('/(tabs)');
  };

  // Pick the factor to use (emailed code first, then SMS, authenticator, backup)
  // and send the code where one is needed.
  const startSecondFactor = async (attempt: NonNullable<typeof signIn>) => {
    const factors = attempt.supportedSecondFactors ?? [];
    const pick = (s: SecondFactorStrategy) => factors.find((f) => f.strategy === s);
    const factor =
      pick('email_code') ?? pick('phone_code') ?? pick('totp') ?? pick('backup_code');
    if (!factor) {
      setError("This account needs a verification method the app doesn't support yet. Sign in on the website instead.");
      return;
    }
    if (factor.strategy === 'email_code') {
      await attempt.prepareSecondFactor({ strategy: 'email_code', emailAddressId: factor.emailAddressId });
      setCodeSentTo(factor.safeIdentifier ?? email.trim());
    } else if (factor.strategy === 'phone_code') {
      await attempt.prepareSecondFactor({ strategy: 'phone_code', phoneNumberId: factor.phoneNumberId });
      setCodeSentTo(factor.safeIdentifier ?? null);
    } else {
      setCodeSentTo(null);
    }
    setCode('');
    setSecondFactor(factor.strategy as SecondFactorStrategy);
  };

  const onVerify = async () => {
    if (!isLoaded || submitting || !secondFactor) return;
    setError(null);
    setSubmitting(true);
    try {
      const attempt = await signIn.attemptSecondFactor({ strategy: secondFactor, code: code.trim() });
      if (attempt.status === 'complete') {
        await finish(attempt.createdSessionId);
      } else {
        setError('Verification incomplete. Please try again.');
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.message ?? 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const onResend = async () => {
    if (!isLoaded || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await startSecondFactor(signIn);
    } catch (err: any) {
      setError(err?.errors?.[0]?.message ?? "Couldn't resend the code.");
    } finally {
      setSubmitting(false);
    }
  };

  const onBack = () => {
    setSecondFactor(null);
    setCode('');
    setError(null);
  };

  const onSignIn = async () => {
    if (!isLoaded || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const attempt = await signIn.create({ identifier: email.trim(), password });
      if (attempt.status === 'complete') {
        await finish(attempt.createdSessionId);
      } else if (attempt.status === 'needs_second_factor') {
        await startSecondFactor(attempt);
      } else if (attempt.status === 'needs_new_password') {
        setError('You need to set a new password. Use "Forgot password" on the website, then sign in here.');
      } else {
        setError('Additional verification is required to sign in. Please try again or sign in on the website.');
      }
    } catch (err: any) {
      setError(err?.errors?.[0]?.message ?? 'Sign-in failed. Check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const errorBox = error ? (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle" size={16} color={colors.danger} />
      <Text style={styles.error}>{error}</Text>
    </View>
  ) : null;

  if (secondFactor) {
    const prompt =
      secondFactor === 'totp'
        ? 'Enter the 6-digit code from your authenticator app.'
        : secondFactor === 'backup_code'
          ? 'Enter one of your backup codes.'
          : `Enter the code we sent to ${codeSentTo ?? 'you'}.`;
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.codeIcon}>
            <Ionicons
              name={secondFactor === 'email_code' ? 'mail-unread' : 'shield-checkmark'}
              size={28}
              color={colors.primaryText}
            />
          </View>
          <Text style={styles.title}>Verify it's you</Text>
          <Text style={styles.subtitle}>{prompt}</Text>
          <TextInput
            style={styles.codeInput}
            placeholder={secondFactor === 'backup_code' ? 'Backup code' : '000000'}
            placeholderTextColor={colors.subtle}
            keyboardType={secondFactor === 'backup_code' ? 'default' : 'number-pad'}
            autoCapitalize="none"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            textAlign="center"
            maxLength={secondFactor === 'backup_code' ? 20 : 8}
            value={code}
            onChangeText={setCode}
            accessibilityLabel="Verification code"
          />
          {errorBox}
          <View style={{ marginTop: spacing.sm }}>
            <Button label="Verify" onPress={onVerify} loading={submitting} disabled={!code.trim()} />
          </View>
          <View style={styles.footer}>
            {secondFactor === 'email_code' || secondFactor === 'phone_code' ? (
              <>
                <TouchableOpacity onPress={onResend} accessibilityRole="button" hitSlop={8}>
                  <Text style={styles.link}>Resend code</Text>
                </TouchableOpacity>
                <Text style={styles.footerText}>  ·  </Text>
              </>
            ) : null}
            <TouchableOpacity onPress={onBack} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}>Back</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <BrandLogo size={84} style={styles.brandMark} />
        <Text style={styles.title}>
          The Quality <Text style={styles.titleAccent}>Market</Text>
        </Text>
        <Text style={styles.subtitle}>Welcome back — sign in to your account</Text>

        <Text style={styles.label}>Email</Text>
        <View style={styles.inputRow}>
          <Ionicons name="mail-outline" size={18} color={colors.subtle} />
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
        </View>

        <Text style={styles.label}>Password</Text>
        <View style={styles.inputRow}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.subtle} />
          <TextInput
            style={styles.input}
            placeholder="Your password"
            placeholderTextColor={colors.subtle}
            secureTextEntry={!showPassword}
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity
            onPress={() => setShowPassword((v) => !v)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={19}
              color={colors.muted}
            />
          </TouchableOpacity>
        </View>

        {errorBox}

        <View style={{ marginTop: spacing.sm }}>
          <Button label="Sign in" onPress={onSignIn} loading={submitting} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>No account? </Text>
          <Link href="/(auth)/sign-up" style={styles.link}>
            Create one
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  brandMark: {
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 26,
    fontFamily: fonts.bold,
    color: colors.text,
    textAlign: 'center',
  },
  titleAccent: { color: colors.primary },
  subtitle: {
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: spacing.xl,
    fontFamily: fonts.regular,
  },
  label: {
    fontSize: 13,
    color: colors.muted,
    fontFamily: fonts.medium,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    minHeight: 50,
    marginBottom: spacing.md,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    fontFamily: fonts.regular,
    paddingVertical: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  codeIcon: {
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  codeInput: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    fontSize: 24,
    letterSpacing: 8,
    color: colors.text,
    fontFamily: fonts.bold,
    marginBottom: spacing.md,
  },
  error: { color: colors.dangerDeep, fontSize: 13, flex: 1, fontFamily: fonts.medium },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.lg },
  footerText: { color: colors.muted, fontFamily: fonts.regular },
  link: { color: colors.primary, fontFamily: fonts.semibold },
});
