import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { APP_ROUTES } from '@/src/core/constants/appRoutes';
import { useRegister } from '../../hooks/useRegister';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  placeholder: '#9AA1AE',
  field: '#F3F4F6',
  line: '#E6E8EC',
  errorBg: '#FDECEE',
  errorText: '#A61B2B',
};

type FieldProps = TextInputProps & {
  label: string;
  hint?: string;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  trailing?: React.ReactNode;
};

function Field({ label, hint, inputRef, trailing, style, ...inputProps }: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputContainer, focused && styles.inputContainerFocused]}>
        <TextInput
          ref={inputRef}
          style={[styles.input, style]}
          placeholderTextColor={COLORS.placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...inputProps}
        />
        {trailing}
      </View>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export default function RegisterScreen() {
  const navigation = useNavigation<any>();
  const { register, isLoading, error, clearError } = useRegister();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const emailRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const confirmRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const onChange = (setter: (val: string) => void) => (val: string) => {
    setter(val);
    if (validationError) setValidationError(null);
  };

  const handleRegister = async () => {
    clearError();
    setValidationError(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setValidationError("Veuillez saisir votre nom complet.");
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setValidationError("Veuillez saisir votre adresse e-mail.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setValidationError("Veuillez saisir une adresse e-mail valide.");
      return;
    }

    const trimmedPhone = phoneNumber.trim();
    if (!trimmedPhone) {
      setValidationError("Veuillez renseigner un numéro de téléphone pour les urgences.");
      return;
    }

    if (password.length < 8) {
      setValidationError("Le mot de passe doit comporter au moins 8 caractères.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Les mots de passe ne correspondent pas.");
      return;
    }

    try {
      await register({
        fullName: trimmedName,
        email: trimmedEmail,
        phoneNumber: trimmedPhone,
        password,
      });
      // On success, Redux state updates isAuthenticated -> router switches to AppTab!
    } catch (err) {
      // Error is caught and surfaced by useRegister
    }
  };

  const activeError = validationError || error;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      {/* En-tête rouge, même langage visuel que l'écran d'accueil */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.title}>Créer un compte</Text>
        <Text style={styles.subtitle}>
          Quelques informations pour creer votre profil.
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.sheet}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {activeError && (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={20} color={COLORS.signal} />
              <Text style={styles.errorText}>{activeError}</Text>
              <TouchableOpacity
                onPress={() => {
                  clearError();
                  setValidationError(null);
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Fermer le message"
              >
                <Ionicons name="close" size={18} color={COLORS.errorText} />
              </TouchableOpacity>
            </View>
          )}

          <Field
            label="Nom complet"
            placeholder="Prénom et nom"
            value={fullName}
            onChangeText={onChange(setFullName)}
            editable={!isLoading}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            blurOnSubmit={false}
          />

          <Field
            label="Adresse e-mail"
            placeholder="vous@exemple.com"
            inputRef={emailRef}
            value={email}
            onChangeText={onChange(setEmail)}
            editable={!isLoading}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => phoneRef.current?.focus()}
            blurOnSubmit={false}
          />

          <Field
            label="Numéro de téléphone"
            hint="Les secours pourront vous joindre sur ce numéro."
            placeholder="+212 6 12 34 56 78"
            inputRef={phoneRef}
            value={phoneNumber}
            onChangeText={onChange(setPhoneNumber)}
            editable={!isLoading}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
          />

          <Field
            label="Mot de passe"
            hint="8 caractères minimum."
            placeholder="Choisissez un mot de passe"
            inputRef={passwordRef}
            value={password}
            onChangeText={onChange(setPassword)}
            editable={!isLoading}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            blurOnSubmit={false}
            trailing={
              <TouchableOpacity
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
              >
                <Text style={styles.toggleText}>
                  {showPassword ? 'Masquer' : 'Afficher'}
                </Text>
              </TouchableOpacity>
            }
          />

          <Field
            label="Confirmer le mot de passe"
            placeholder="Saisissez-le à nouveau"
            inputRef={confirmRef}
            value={confirmPassword}
            onChangeText={onChange(setConfirmPassword)}
            editable={!isLoading}
            secureTextEntry={!showConfirmPassword}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={handleRegister}
            trailing={
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
              >
                <Text style={styles.toggleText}>
                  {showConfirmPassword ? 'Masquer' : 'Afficher'}
                </Text>
              </TouchableOpacity>
            }
          />

          <TouchableOpacity
            style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
            onPress={handleRegister}
            disabled={isLoading}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.submitButtonText}>Créer mon compte</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Vous avez déjà un compte ?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate(APP_ROUTES.auth.login)}
              disabled={isLoading}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Text style={styles.footerLink}>Se connecter</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.signal,
  },

  // En-tête
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 28,
  },
  backButton: {
    width: 40,
    height: 40,
    marginLeft: -8,
    marginBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.85)',
    maxWidth: 300,
  },

  // Feuille blanche
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 32,
  },

  // Erreur
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.errorBg,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 20,
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    color: COLORS.errorText,
  },

  // Champs
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: COLORS.field,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  inputContainerFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.ink,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    color: COLORS.ink,
  },
  fieldHint: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },

  // Actions
  submitButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
  },
  footerText: {
    fontSize: 14,
    color: COLORS.muted,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
});