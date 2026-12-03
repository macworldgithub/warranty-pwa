import React from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { resolveMedia } from '../../../web/storage';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { LoanAgreement } from '../../types';

const SLOTS: { key: 'front' | 'rear' | 'driverSide' | 'passengerSide' | 'odometerDash'; label: string }[] = [
  { key: 'front', label: 'Front' },
  { key: 'rear', label: 'Rear' },
  { key: 'driverSide', label: 'Driver side' },
  { key: 'passengerSide', label: 'Passenger side' },
  { key: 'odometerDash', label: 'Odo / dash' },
];

// Only stored files and inline images can be shown; anything else (such as a
// phone-local link saved by an old app version) has no image to load.
const SHOWABLE = /^(\/uploads\/|https?:\/\/|data:image\/)/i;

type Photo = { label: string; url: string };

export const collectLoanPhotos = (photos?: Record<string, string | undefined>): Photo[] =>
  SLOTS.flatMap(slot => {
    const url = photos?.[slot.key];
    return url && SHOWABLE.test(url) ? [{ label: slot.label, url }] : [];
  });

function Group({ title, photos }: { title: string; photos: Photo[] }) {
  if (!photos.length) return null;
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.grid}>
        {photos.map(photo => {
          const uri = resolveMedia(photo.url);
          return (
            <TouchableOpacity key={photo.label} style={styles.thumbWrap} activeOpacity={0.8}
              onPress={() => { void Linking.openURL(uri); }} accessibilityRole="imagebutton"
              accessibilityLabel={`${title}: ${photo.label}`}>
              <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
              <Text style={styles.thumbLabel}>{photo.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/** Condition photos taken when the loaner was issued and returned, plus the driver licence photo. */
export function LoanConditionPhotos({ agreement }: { agreement: LoanAgreement }) {
  const out = collectLoanPhotos(agreement.outbound?.photos as Record<string, string | undefined> | undefined);
  const back = collectLoanPhotos(agreement.inbound?.photos as Record<string, string | undefined> | undefined);
  const licence = agreement.customer?.licencePhotoUrl;
  const licencePhotos: Photo[] = licence && SHOWABLE.test(licence) ? [{ label: 'Licence', url: licence }] : [];
  const none = !out.length && !back.length && !licencePhotos.length;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Condition Photos</Text>
      {none ? <Text style={styles.empty}>No photos were recorded for this agreement.</Text> : (
        <>
          <Group title="Departure" photos={out} />
          <Group title="Return" photos={back} />
          <Group title="Driver licence" photos={licencePhotos} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceElevated || '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 4,
  },
  empty: { fontSize: 12, color: colors.textSecondary },
  group: { marginBottom: spacing.sm },
  groupTitle: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumbWrap: { width: 104 },
  thumb: { width: 104, height: 78, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.border },
  thumbLabel: { marginTop: 3, fontSize: 11, color: colors.textSecondary, textAlign: 'center' },
});
