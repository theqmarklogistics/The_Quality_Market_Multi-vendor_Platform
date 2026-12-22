// Email + password sign-up via Clerk, with email verification code.
// New users land as CUSTOMER (the backend's default role).
// The Clerk instance requires first name, last name and username, so they are
// collected here too; without them Clerk ends in `missing_requirements` and
// the sign-up never completes even after a correct code.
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
import { useSignUp } from '@clerk/clerk-expo';
import { Ionicons } from '@expo/vector-icons';
import { Button, PasswordInput } from '@/components/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { colors, fonts, radius, spacing } from '@/theme';

export default function SignUpScreen() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const router = useRouter();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  // Email already verified, but Clerk still wants some fields filled in.
  const [emailVerified, setEmailVerified] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const FIELD_LABELS: Record<string, string> = {
    first_name: 'first name',
    last_name: 'last name',
    username: 'username',
    password: 'password',
    email_address: 'email',
    phone_number: 'phone number',
  };

  // Moves the flow forward from whatever state Clerk reports.
  const finish = async (result: NonNullable<typeof signUp>) => {
    if (result.status === 'complete' && result.createdSessionId) {
      await setActive!({ session: result.createdSessionId });
      router.replace('/(tabs)');
      return;
    }
    if (result.unverifiedFields?.includes('email_address')) {
      setPendingVerification(true);
      return;
    }
    // Email is verified but required profile fields are missing.
    const missing = (result.missingFields ?? []).map((f) => FIELD_LABELS[f] ?? f);
    setEmailVerified(true);
    setPendingVerification(false);
    setError(
      missing.length
        ? `Your email is verified. Please add your ${missing.join(', ')} to finish.`
        : 'Sign-up could not be completed. Please try again.',
    );
  };

  const clerkError = (err: any, fallback: string) =>
    err?.errors?.[0]?.longMessage ?? err?.errors?.[0]?.message ?? fallback;

  const onSignUp = async () => {
    if (!isLoaded || submitting) return;
    setError(null);
    setNotice(null);
    if (!firstName.trim() || !lastName.trim() || !username.trim()) {
      setError('Please fill in your first name, last name and username.');
      return;
    }
    if (!emailVerified && password !== confirmPassword) {
      setError('The passwords don\'t match. Please type the same password twice.');
      return;
    }
    setSubmitting(true);
    try {
      const profile = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
      };
      if (emailVerified) {
        // Resume the existing sign-up instead of starting a new one.
        const result = await signUp.update(profile);
        await finish(result);
      } else {
        await signUp.create({ ...profile, emailAddress: email.trim(), password });
        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
        setCode('');
        setPendingVerification(true);
      }
    } catch (err: any) {
      setError(clerkError(err, 'Sign-up failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const onVerify = async () => {
    if (!isLoaded || submitting) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await signUp.attemptEmailAddressVerification({ code: code.trim() });
      await finish(result);
    } catch (err: any) {
      if (err?.errors?.[0]?.code === 'verification_already_verified') {
        // An earlier attempt verified the email; carry on from there.
        await finish(signUp).catch((e) => setError(clerkError(e, 'Sign-up failed.')));
      } else {
        setError(clerkError(err, 'Invalid verification code.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const onResend = async () => {
    if (!isLoaded || submitting) return;
    setError(null);
    try {
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setCode('');
      setNotice(`A new code was sent to ${email.trim()}.`);
    } catch (err: any) {
      setError(clerkError(err, 'Could not resend the code.'));
    }
  };

  const errorBox = error ? (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle" size={16} color={colors.danger} />
      <Text style={styles.error}>{error}</Text>
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {pendingVerification ? (
        <View style={styles.brandMark}>
          <Ionicons name="mail-unread" size={28} color={colors.primaryText} />
        </View>
      ) : (
        <BrandLogo size={84} style={styles.brandLogo} />
      )}

      {pendingVerification ? (
        <>
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>Enter the code sent to {email}</Text>
          <TextInput
            style={styles.codeInput}
            placeholder="000000"
            placeholderTextColor={colors.subtle}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textAlign="center"
            maxLength={8}
            value={code}
            onChangeText={setCode}
          />
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          {errorBox}
          <View style={{ marginTop: spacing.sm }}>
            <Button label="Verify" onPress={onVerify} loading={submitting} />
          </View>
          <View style={styles.footer}>
            <Text style={styles.footerText}>Didn't get it? </Text>
            <TouchableOpacity onPress={onResend} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}>Resend code</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>
            Join The Quality <Text style={styles.subtitleAccent}>Market</Text> in a minute
          </Text>

          <View style={styles.nameRow}>
            <View style={styles.flex1}>
              <Text style={styles.label}>First name</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="First name"
                  placeholderTextColor={colors.subtle}
                  autoComplete="given-name"
                  textContentType="givenName"
                  value={firstName}
                  onChangeText={setFirstName}
                />
              </View>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.label}>Last name</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Last name"
                  placeholderTextColor={colors.subtle}
                  autoComplete="family-name"
                  textContentType="familyName"
                  value={lastName}
                  onChangeText={setLastName}
                />
              </View>
            </View>
          </View>

          <Text style={styles.label}>Username</Text>
          <View style={styles.inputRow}>
            <Ionicons name="at-outline" size={18} color={colors.subtle} />
            <TextInput
              style={styles.input}
              placeholder="Choose a username"
              placeholderTextColor={colors.subtle}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username-new"
              value={username}
              onChangeText={setUsername}
            />
          </View>

          {!emailVerified ? (
            <>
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
            </>
          ) : null}

          {!emailVerified ? (
            <>
              <Text style={styles.label}>Password</Text>
              <PasswordInput
                placeholder="Choose a password"
                autoComplete="new-password"
                value={password}
                onChangeText={setPassword}
              />

              <Text style={styles.label}>Confirm password</Text>
              <PasswordInput
                placeholder="Type the password again"
                autoComplete="new-password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
              {confirmPassword.length > 0 && confirmPassword !== password ? (
                <Text style={styles.mismatch} accessibilityLiveRegion="polite">
                  Passwords don't match yet.
                </Text>
              ) : null}
            </>
          ) : null}

          {errorBox}
          <View style={{ marginTop: spacing.sm }}>
            <Button
              label={emailVerified ? 'Finish sign-up' : 'Sign up'}
              onPress={onSignUp}
              loading={submitting}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/sign-in" style={styles.link}>
              Sign in
            </Link>
          </View>
        </>
      )}
        </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1 },
  nameRow: { flexDirection: 'row', gap: spacing.sm },
  mismatch: {
    color: colors.dangerDeep,
    fontSize: 13,
    fontFamily: fonts.medium,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  notice: {
    color: colors.muted,
    fontSize: 13,
    fontFamily: fonts.medium,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  brandMark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  brandLogo: { alignSelf: 'center', marginBottom: spacing.md },
  title: {
    fontSize: 26,
    fontFamily: fonts.bold,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: spacing.xl,
    fontFamily: fonts.regular,
  },
  subtitleAccent: { color: colors.primary, fontFamily: fonts.semibold },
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.dangerBg,
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  error: { color: colors.dangerDeep, fontSize: 13, flex: 1, fontFamily: fonts.medium },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.lg },
  footerText: { color: colors.muted, fontFamily: fonts.regular },
  link: { color: colors.primary, fontFamily: fonts.semibold },
});
