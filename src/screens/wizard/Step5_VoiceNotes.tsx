import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { Icon } from '../../components/common/Icon';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { VoiceToTechButton } from '../../components/voice/VoiceToTechButton';
import { useCaseWizard } from '../../context/CaseWizardContext';
import { VoiceNote } from '../../types';

interface Step5Props {
  onNext: () => void;
  onPrev: () => void;
}

const PROMPT_SUGGESTIONS = [
  'Describe customer concern & diagnostic path',
  'What did you observe on the component failure / leak?',
  'State DTC codes and freeze-frame values on VDS',
  'Detail post-repair calibration & road test result',
];

export const Step5_VoiceNotes: React.FC<Step5Props> = ({ onNext, onPrev }) => {
  const {
    concernTitle,
    technicianNotes,
    setTechnicianNotes,
    voiceNotes,
    addVoiceNote,
    removeVoiceNote,
    resolvedRules,
  } = useCaseWizard();

  const [activeSuggestion, setActiveSuggestion] = useState(PROMPT_SUGGESTIONS[0]);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [manualText, setManualText] = useState('');
  const [threeCTarget, setThreeCTarget] = useState<'note' | 'concern' | 'cause' | 'correction'>('note');

  const handleStartEdit = (note: VoiceNote) => {
    setEditingNoteId(note.id);
    setEditText(note.transcript);
  };

  const handleSaveEdit = (noteId: string) => {
    const existing = voiceNotes.find(n => n.id === noteId);
    if (existing && editText.trim()) {
      removeVoiceNote(noteId);
      addVoiceNote({
        ...existing,
        transcript: editText.trim(),
        isEdited: true,
      });
    }
    setEditingNoteId(null);
  };

  const handleAddManualNote = () => {
    if (!manualText.trim()) return;
    addVoiceNote({
      id: `vn_manual_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      durationSeconds: 0,
      transcript: manualText.trim(),
      recordedAt: new Date().toISOString(),
      isEdited: false,
    });
    setManualText('');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Header */}
      <View style={styles.introHeader}>
        <View style={styles.titleRow}>
          <Text style={styles.sectionTitle}>Technician Notes & Dictation</Text>
          <Badge
            label={`${voiceNotes.length} Note${voiceNotes.length !== 1 ? 's' : ''}`}
            variant={voiceNotes.length > 0 ? 'success' : 'neutral'}
            size="sm"
          />
        </View>
        <Text style={styles.sectionDesc}>
          Hold button below to dictate spoken notes or type manual observations.
        </Text>
      </View>

      {/* Technician Notes — Three C's */}
      <Card title="Technician Notes — Three C's">
        <Text style={styles.subtext}>Record structured Concern, Cause, and Correction details for the claim.</Text>
        {(
          [
            { key: 'concern', label: 'Concern', placeholder: 'Customer complaint / symptom observed...', fallback: concernTitle },
            { key: 'cause', label: 'Cause', placeholder: 'Root cause identified during diagnosis...' },
            { key: 'correction', label: 'Correction', placeholder: 'Repair action, parts replaced, and verification...' },
          ] as const
        ).map((field) => (
          <View key={field.key} style={{ marginBottom: spacing.sm }}>
            <Text style={{ fontSize: typography.sizes.xs, fontWeight: typography.weights.bold, color: colors.textPrimary, marginBottom: 4 }}>
              {field.label}
            </Text>
            <TextInput
              accessibilityLabel={field.label}
              placeholder={field.placeholder}
              placeholderTextColor={colors.textMuted}
              value={technicianNotes[field.key] || (field.key === 'concern' ? field.fallback || '' : '')}
              onChangeText={(text) => setTechnicianNotes({ [field.key]: text })}
              multiline
              style={{
                backgroundColor: colors.surfaceElevated,
                borderRadius: spacing.borderRadius.md,
                padding: spacing.sm,
                color: colors.textPrimary,
                fontSize: typography.sizes.sm,
                borderWidth: 1,
                borderColor: colors.borderHighlight,
                minHeight: 54,
              }}
            />
          </View>
        ))}
      </Card>

      {/* Dictation Card */}
      <Card title="Voice to Tech Dictation">
        <Text style={styles.subtext}>Dictate into:</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm }}>
          {(
            [
              { id: 'note', label: 'Voice Note' },
              { id: 'concern', label: 'Concern' },
              { id: 'cause', label: 'Cause' },
              { id: 'correction', label: 'Correction' },
            ] as const
          ).map((opt) => (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.75}
              onPress={() => setThreeCTarget(opt.id)}
              style={[styles.suggestionChip, threeCTarget === opt.id && styles.suggestionChipSelected]}
            >
              <Text style={[styles.suggestionText, threeCTarget === opt.id && styles.suggestionTextSelected]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.subtext}>Tap a suggestion to guide your dictation:</Text>
        <View style={styles.suggestionsContainer}>
          {PROMPT_SUGGESTIONS.map((sug, idx) => {
            const isSelected = activeSuggestion === sug;
            return (
              <TouchableOpacity
                key={idx}
                activeOpacity={0.75}
                onPress={() => setActiveSuggestion(sug)}
                style={[
                  styles.suggestionChip,
                  isSelected && styles.suggestionChipSelected,
                ]}
              >
                <Icon
                  name="sparkles"
                  size={12}
                  color={isSelected ? colors.primaryLight : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.suggestionText,
                    isSelected && styles.suggestionTextSelected,
                  ]}
                >
                  {sug}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <VoiceToTechButton
          promptSuggestion={activeSuggestion}
          onTranscriptReady={note => {
            if (threeCTarget !== 'note') {
              const existing = (technicianNotes[threeCTarget] || '').trim();
              setTechnicianNotes({ [threeCTarget]: existing ? `${existing} ${note.transcript}` : note.transcript });
            }
            addVoiceNote(note);
          }}
        />

        {/* Manual Type Alternative */}
        <View style={{ marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text style={styles.subtext}>Or type technician notes manually:</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
            <TextInput
              placeholder="e.g. Defective seal caused coolant seepage onto harness..."
              placeholderTextColor={colors.textMuted}
              value={manualText}
              onChangeText={setManualText}
              multiline
              style={{
                flex: 1,
                backgroundColor: colors.surfaceElevated,
                borderRadius: spacing.borderRadius.md,
                padding: spacing.md,
                color: colors.textPrimary,
                fontSize: typography.sizes.sm,
                borderWidth: 1,
                borderColor: colors.borderHighlight,
                minHeight: 60,
              }}
            />
            <Button
              title="Add Note"
              variant="primary"
              size="sm"
              disabled={!manualText.trim()}
              onPress={handleAddManualNote}
              style={{ alignSelf: 'flex-end', height: 48 }}
            />
          </View>
        </View>
      </Card>

      {/* Recorded Voice Notes List */}
      <Card title={`Recorded Case Notes (${voiceNotes.length})`}>
        {voiceNotes.length > 0 ? (
          voiceNotes.map(note => {
            const isEditing = editingNoteId === note.id;
            const pinnedRule = resolvedRules.find(r => r.ruleKey === note.pinnedToRuleKey);

            return (
              <View key={note.id} style={styles.noteItem}>
                <View style={styles.noteHeader}>
                  <View style={styles.noteHeaderLeft}>
                    <Icon name="mic" size={16} color={colors.primary} />
                    <Text style={styles.noteDuration}>
                      {note.durationSeconds}s audio recording
                    </Text>
                    {note.isEdited && (
                      <Badge label="Edited" variant="neutral" size="sm" />
                    )}
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => removeVoiceNote(note.id)}
                    style={styles.deleteNoteBtn}
                  >
                    <Icon name="trash" size={14} color={colors.danger} />
                  </TouchableOpacity>
                </View>

                {pinnedRule && (
                  <View style={styles.pinnedPill}>
                    <Icon name="pin" size={12} color={colors.primaryLight} />
                    <Text style={styles.pinnedPillText}>
                      Pinned to: {pinnedRule.name}
                    </Text>
                  </View>
                )}

                {isEditing ? (
                  <View style={styles.editArea}>
                    <TextInput
                      value={editText}
                      onChangeText={setEditText}
                      multiline
                      style={styles.editInput}
                    />
                    <View style={styles.editActions}>
                      <Button
                        title="Cancel"
                        variant="ghost"
                        size="sm"
                        onPress={() => setEditingNoteId(null)}
                      />
                      <Button
                        title="Save Changes"
                        variant="primary"
                        size="sm"
                        onPress={() => handleSaveEdit(note.id)}
                      />
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => handleStartEdit(note)}
                    style={styles.transcriptTouch}
                  >
                    <Text style={styles.transcriptText}>
                      "{note.transcript}"
                    </Text>
                    <Text style={styles.tapToEditHint}>Tap text to edit</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        ) : (
          <View style={styles.emptyNotesBox}>
            <Icon name="mic" size={32} color={colors.surfaceElevated} />
            <Text style={styles.emptyNotesText}>
              No voice notes recorded yet. Dictate your technician findings above.
            </Text>
          </View>
        )}
      </Card>

      {/* Nav Row */}
      <View style={styles.navRow}>
        <Button
          title="Back"
          variant="secondary"
          onPress={onPrev}
          leftIcon={<Icon name="chevron-left" size={18} color={colors.textPrimary} />}
          style={{ flex: 1 }}
        />
        <Button
          title="Review & Submit"
          variant="primary"
          onPress={onNext}
          rightIcon={<Icon name="chevron-right" size={18} color={colors.textInverse} />}
          style={{ flex: 2 }}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    paddingBottom: 60,
  },
  introHeader: {
    marginBottom: spacing.lg,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  sectionDesc: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    marginTop: 4,
  },
  subtext: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  suggestionsContainer: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: spacing.borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.borderHighlight,
    gap: spacing.xs,
  },
  suggestionChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryGlow,
  },
  suggestionText: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    flex: 1,
  },
  suggestionTextSelected: {
    color: colors.primaryLight,
    fontWeight: typography.weights.bold,
  },
  noteItem: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: spacing.borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderHighlight,
  },
  noteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  noteHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  noteDuration: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  deleteNoteBtn: {
    padding: 4,
  },
  pinnedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: spacing.borderRadius.sm,
    marginBottom: spacing.xs,
    gap: 4,
  },
  pinnedPillText: {
    fontSize: 10,
    color: colors.primaryLight,
    fontWeight: typography.weights.semibold,
  },
  transcriptTouch: {
    marginTop: 2,
  },
  transcriptText: {
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
    fontStyle: 'italic',
    lineHeight: 20,
  },
  tapToEditHint: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
  editArea: {
    marginTop: spacing.xs,
  },
  editInput: {
    backgroundColor: colors.surface,
    borderRadius: spacing.borderRadius.sm,
    padding: spacing.sm,
    color: colors.textPrimary,
    fontSize: typography.sizes.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    minHeight: 60,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  emptyNotesBox: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  emptyNotesText: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  navRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
});

