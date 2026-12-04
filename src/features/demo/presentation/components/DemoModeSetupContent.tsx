import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useAppDispatch, useAppSelector } from '@/src/core/redux/hooks';
import ToastService from '@/src/core/components/ToastService';
import type { LatLonCoordinate } from '@/src/features/map/models/DirectionsModels';
import DemoConfigurationService, {
  type LocationMode,
} from '@/src/features/demo/services/DemoConfigurationService';
import DemoMovementSimulator from '@/src/features/demo/services/DemoMovementSimulator';
import {
  clearDemoRouteSummary,
  setDemoConfiguration,
} from '@/src/features/demo/presentation/redux/demoSlice';
import { useLocation } from '@/src/features/geolocation/hooks/useLocation';
import DemoPositionPickerModal from './DemoPositionPickerModal';

const COLORS = {
  signal: '#D72638',
  ink: '#16181D',
  muted: '#6B7280',
  line: '#E6E8EC',
};

export interface DemoModeSetupContentProps {
  isModal?: boolean;
  onClose?: () => void;
  onModeApplied?: (mode: LocationMode) => void;
}

export default function DemoModeSetupContent({
  isModal = false,
  onClose,
  onModeApplied,
}: DemoModeSetupContentProps) {
  const dispatch = useAppDispatch();
  const demoState = useAppSelector((state) => state.demo);
  const { stopTracking, fetchCurrentPosition, requestPermission } = useLocation();

  const [mode, setMode] = useState<LocationMode>('DEMO');
  const [selectedPosition, setSelectedPosition] = useState<LatLonCoordinate | null>(
    demoState.initialPosition
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleConfirmPosition = (pos: LatLonCoordinate) => {
    setSelectedPosition(pos);
    setIsPickerOpen(false);
  };

  const handleActivateDemo = async () => {
    if (!selectedPosition) {
      setIsPickerOpen(true);
      return;
    }

    setIsSaving(true);
    try {
      DemoMovementSimulator.reset(selectedPosition);
      stopTracking();
      const saved = await DemoConfigurationService.enableDemoMode(selectedPosition);
      dispatch(clearDemoRouteSummary());
      dispatch(setDemoConfiguration(saved));
      await requestPermission();
      await fetchCurrentPosition().catch(() => null);
      ToastService.success('Mode DEMO activé.');
      onModeApplied?.('DEMO');
      onClose?.();
    } catch (err: any) {
      ToastService.error(err?.message || "Impossible d'activer le mode DEMO.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleActivateNormal = async () => {
    setIsSaving(true);
    try {
      DemoMovementSimulator.reset(null);
      stopTracking();
      const saved = await DemoConfigurationService.enableNormalMode();
      dispatch(clearDemoRouteSummary());
      dispatch(setDemoConfiguration(saved));
      ToastService.info('GPS réel activé.');
      onModeApplied?.('NORMAL');
      onClose?.();
    } catch (err: any) {
      ToastService.error(err?.message || 'Impossible de passer en GPS réel.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = () => {
    if (mode === 'DEMO') handleActivateDemo();
    else handleActivateNormal();
  };

  const ctaLabel =
    mode === 'DEMO' && !selectedPosition ? 'Choisir une position' : 'Continuer';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        {isModal && onClose ? (
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          >
            <Ionicons name="close" size={24} color={COLORS.ink} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>Localisation</Text>

        <View style={styles.options}>
          <Option
            label="Simulation (DEMO)"
            selected={mode === 'DEMO'}
            disabled={isSaving}
            onPress={() => setMode('DEMO')}
          >
            {mode === 'DEMO' ? (
              <TouchableOpacity
                style={styles.positionRow}
                onPress={() => setIsPickerOpen(true)}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="Modifier la position de départ"
              >
                <Text
                  style={[
                    styles.positionValue,
                    !selectedPosition && styles.positionEmpty,
                  ]}
                  numberOfLines={1}
                >
                  {selectedPosition
                    ? `${selectedPosition.latitude.toFixed(5)}, ${selectedPosition.longitude.toFixed(5)}`
                    : 'Position de départ non définie'}
                </Text>
                <Text style={styles.positionAction}>
                  {selectedPosition ? 'Modifier' : 'Choisir'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </Option>

          <Option
            label="GPS réel"
            selected={mode === 'NORMAL'}
            disabled={isSaving}
            onPress={() => setMode('NORMAL')}
          />
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.cta, isSaving && styles.ctaDisabled]}
          onPress={handleContinue}
          disabled={isSaving}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>{ctaLabel}</Text>
          )}
        </TouchableOpacity>
      </View>

      <DemoPositionPickerModal
        visible={isPickerOpen}
        initialPosition={selectedPosition}
        onCancel={() => setIsPickerOpen(false)}
        onConfirm={handleConfirmPosition}
      />
    </SafeAreaView>
  );
}

function Option({
  label,
  selected,
  disabled,
  onPress,
  children,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={[styles.option, selected && styles.optionSelected]}>
      <TouchableOpacity
        style={styles.optionRow}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.7}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
      >
        <Text style={styles.optionLabel}>{label}</Text>
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      </TouchableOpacity>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 48,
    paddingHorizontal: 20,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.4,
  },
  options: {
    marginTop: 28,
    gap: 12,
  },
  option: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  optionSelected: {
    borderColor: COLORS.ink,
  },
  optionRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: COLORS.ink,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.ink,
  },
  positionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
  },
  positionValue: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink,
  },
  positionEmpty: {
    color: COLORS.muted,
  },
  positionAction: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.signal,
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  cta: {
    height: 52,
    borderRadius: 12,
    backgroundColor: COLORS.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaDisabled: {
    opacity: 0.6,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});