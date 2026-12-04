import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppSelector } from '@/src/core/redux/hooks';

interface CreateIncidentModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (description: string) => Promise<boolean>;
  isSubmitting?: boolean;
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const PRESET_TYPES: { label: string; icon: IconName }[] = [
  { label: 'Malaise / Inconscience', icon: 'heart-outline' },
  { label: 'Accident de la route', icon: 'car-outline' },
  { label: 'Chute / Blessure grave', icon: 'medkit-outline' },
  { label: 'Agression / Danger', icon: 'shield-outline' },
  { label: 'Autre urgence', icon: 'alert-circle-outline' },
];

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#596070',
  placeholder: '#9AA1AE',
  field: '#F3F4F6',
  line: '#E6E8EC',
  ok: '#1F9D6B',
  warn: '#D98A00',
};

export default function CreateIncidentModal({
  visible,
  onClose,
  onSubmit,
  isSubmitting = false,
}: CreateIncidentModalProps) {
  const [selectedType, setSelectedType] = useState(PRESET_TYPES[0].label);
  const [details, setDetails] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const deviceCoords = useAppSelector((state) => state.geolocation.deviceCoords);

  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const handleSend = async () => {
    const fullDescription = details.trim()
      ? `[${selectedType}] ${details.trim()}`
      : `[${selectedType}]`;
    const success = await onSubmit(fullDescription);
    if (success) {
      setDetails('');
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <View style={styles.overlay}>
        {/* Toucher l'arrière-plan ferme la feuille */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          disabled={isSubmitting}
          accessibilityLabel="Fermer"
        />

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.sheet, { maxHeight: windowHeight * 0.9 }]}>
            {/* En-tête */}
            <View style={styles.header}>
              <Text style={styles.title}>Signaler un incident</Text>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                disabled={isSubmitting}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Ionicons name="close" size={22} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Position */}
              <View style={styles.positionRow}>
                <View
                  style={[
                    styles.positionDot,
                    { backgroundColor: deviceCoords ? COLORS.ok : COLORS.warn },
                  ]}
                />
                <Text style={styles.positionText}>
                  {deviceCoords
                    ? `Position : ${deviceCoords.latitude.toFixed(4)}, ${deviceCoords.longitude.toFixed(4)}${
                        typeof deviceCoords.accuracy === 'number'
                          ? ` (±${deviceCoords.accuracy.toFixed(0)} m)`
                          : ''
                      }`
                    : 'Localisation GPS en cours…'}
                </Text>
              </View>

              {/* Nature de l'urgence */}
              <Text style={styles.sectionLabel}>Nature de l'urgence</Text>
              <View accessibilityRole="radiogroup">
                {PRESET_TYPES.map((type, index) => {
                  const isSelected = selectedType === type.label;
                  return (
                    <TouchableOpacity
                      key={type.label}
                      style={[
                        styles.option,
                        index < PRESET_TYPES.length - 1 && styles.optionDivider,
                      ]}
                      onPress={() => setSelectedType(type.label)}
                      activeOpacity={0.6}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Ionicons name={type.icon} size={22} color={COLORS.ink} />
                      <Text style={[styles.optionLabel, isSelected && styles.optionLabelActive]}>
                        {type.label}
                      </Text>
                      <View style={[styles.radio, isSelected && styles.radioActive]}>
                        {isSelected && <View style={styles.radioDot} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Précisions */}
              <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>
                Précisions (optionnel)
              </Text>
              <TextInput
                style={[styles.input, inputFocused && styles.inputFocused]}
                placeholder="Ex : 2ème étage, personne âgée, saignement…"
                placeholderTextColor={COLORS.placeholder}
                value={details}
                onChangeText={setDetails}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                multiline
                numberOfLines={3}
                maxLength={1800}
                editable={!isSubmitting}
              />
            </ScrollView>

            {/* Actions */}
            <View style={[styles.actions, { paddingBottom: insets.bottom + 16 }]}>
              <TouchableOpacity
                style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
                onPress={handleSend}
                disabled={isSubmitting}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>Envoyer l'alerte</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={isSubmitting}
                activeOpacity={0.6}
                accessibilityRole="button"
              >
                <Text style={styles.cancelBtnText}>Annuler</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(22, 24, 29, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },

  // En-tête
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 8,
  },
  title: {
    flex: 1,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.field,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Contenu
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  positionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 24,
  },
  positionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  positionText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.muted,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 4,
  },
  sectionLabelSpaced: {
    marginTop: 24,
    marginBottom: 8,
  },

  // Options
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 15,
  },
  optionDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    color: COLORS.ink,
  },
  optionLabelActive: {
    fontWeight: '700',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#C9CDD4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: COLORS.ink,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.ink,
  },

  // Champ
  input: {
    minHeight: 96,
    padding: 16,
    borderRadius: 14,
    backgroundColor: COLORS.field,
    borderWidth: 1.5,
    borderColor: 'transparent',
    fontSize: 16,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
  inputFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.ink,
  },

  // Actions
  actions: {
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: '#FFFFFF',
  },
  submitBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cancelBtn: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.muted,
  },
});