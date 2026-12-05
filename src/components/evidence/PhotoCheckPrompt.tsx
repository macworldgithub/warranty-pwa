import React, { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '../../theme/colors';
import { Icon } from '../common/Icon';
import { EvidenceItem } from '../../types';
import type { EvidenceAiResult } from './EvidenceAiPanel';
import { needsReview, replacePrompt } from './evidenceRelevance';
import { checkPhotoRelevance } from './photoCheck';

type SavedItem = Partial<EvidenceItem> & { ruleKey: string };
type Pending = { result: EvidenceAiResult; ruleName: string; retake: () => void };

/**
 * Checks a freshly captured photo in the background and, when it is wrong, unrelated, blank,
 * dark or blurred, asks the user to keep it or replace it. Used by every capture screen so the
 * behaviour is the same everywhere. The capture itself is never delayed or blocked.
 */
export function usePhotoCheck(onSaveEvidence: (item: SavedItem) => void) {
  const [pending, setPending] = useState<Pending | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const check = (item: SavedItem, uri: string, ruleName: string, retake: () => void, mimeType?: string) => {
    void checkPhotoRelevance(uri, item.ruleKey, mimeType).then(result => {
      if (!result || !mounted.current) return;
      onSaveEvidence({ ...item, aiAnalysisId: result.id, aiAnalysis: result });
      if (needsReview(result.relevance)) setPending({ result, ruleName, retake });
    });
  };

  const notice = pending ? replacePrompt(pending.result.relevance, pending.ruleName) : undefined;
  const prompt = (
    <Modal visible={!!pending} transparent animationType="fade" onRequestClose={() => setPending(null)}>
      <View style={styles.overlay}>
        <View style={styles.box} accessibilityRole="alert">
          <Icon name="alert-circle" size={28} color={colors.warning} />
          <Text style={styles.title}>{notice?.title || 'This photo may be invalid'}</Text>
          <Text style={styles.body}>{notice?.body}</Text>
          <Text style={styles.hint}>Replace it with a clear photo of {pending?.ruleName}, or keep it if this is correct.</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, styles.keep]} onPress={() => setPending(null)} accessibilityRole="button">
              <Text style={styles.keepText}>Keep anyway</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.replace]} accessibilityRole="button"
              onPress={() => { const retake = pending?.retake; setPending(null); retake?.(); }}>
              <Text style={styles.replaceText}>Replace photo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
  return { check, prompt };
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  box: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800', color: '#92400E', textAlign: 'center' },
  body: { fontSize: 14, color: '#1F2937', textAlign: 'center' },
  hint: { fontSize: 12, color: '#6B7280', textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8, alignSelf: 'stretch' },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  keep: { borderWidth: 1, borderColor: '#9CA3AF', backgroundColor: '#FFFFFF' },
  keepText: { fontWeight: '700', color: '#374151' },
  replace: { backgroundColor: '#D71920' },
  replaceText: { fontWeight: '800', color: '#FFFFFF' },
});
