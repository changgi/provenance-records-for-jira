import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Stack,
  Inline,
  Text,
  Heading,
  Button,
  Lozenge,
  SectionMessage,
  Spinner,
  Code,
  TextArea,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LOZENGE = {
  ACTIVE: 'success',
  DUE_SOON: 'warning',
  DUE: 'danger',
  ON_HOLD: 'information',
  PERMANENT: 'default',
  UNCLASSIFIED: 'default',
  AWAITING_ANCHOR: 'warning',
  DISPOSED: 'default',
};

const DECISIONS = [
  { id: 'transfer', label: 'Transfer' },
  { id: 'destroy', label: 'Destroy' },
  { id: 'review', label: 'Review' },
  { id: 'retain', label: 'Retain' },
];

function Row({ label, children }) {
  return (
    <Inline space="space.100" alignBlock="center">
      <Box>
        <Text>{label}</Text>
      </Box>
      <Box>{children}</Box>
    </Inline>
  );
}

function Panel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [mode, setMode] = useState(null);
  const [rationale, setRationale] = useState('');
  const [holdReason, setHoldReason] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await invoke('getPanelData');
      if (!result?.ok) {
        setError(result?.message || 'Could not load this record.');
        return;
      }
      setData(result);
      setError(null);
    } catch (e) {
      setError(e?.message || 'Could not load this record.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (name, payload, successText) => {
    setBusy(name);
    setNotice(null);
    try {
      const result = await invoke(name, payload);
      if (result?.ok === false) {
        const problems = (result.problems || []).map((p) => `${p.code}: ${p.message}`).join(' · ');
        setNotice({ type: 'error', text: `${result.message}${problems ? ` — ${problems}` : ''}` });
      } else {
        setNotice({ type: 'success', text: successText(result) });
        setMode(null);
        setRationale('');
        setHoldReason('');
      }
      await load();
    } catch (e) {
      setNotice({ type: 'error', text: e?.message || 'The action failed.' });
    } finally {
      setBusy(null);
    }
  };

  if (error) {
    return (
      <Box padding="space.200">
        <SectionMessage appearance="error" title="Provenance could not read this issue">
          <Text>{error}</Text>
        </SectionMessage>
      </Box>
    );
  }

  if (!data) {
    return (
      <Box padding="space.200">
        <Spinner label="Reading the record" />
      </Box>
    );
  }

  const { file } = data;
  const d = file.disposition;
  const series = file.series;
  const hold = file.hold;
  const isDisposed = Boolean(file.audit?.entries) && (d.state === 'DISPOSED' || file.decision);
  const candidates = data.hasClassification ? [] : data.file.classification?.candidates || [];

  return (
    <Box padding="space.200">
      <Stack space="space.200">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Stack space="space.025">
            <Heading size="small">{series ? series.name : 'Unclassified record'}</Heading>
            <Text size="small" color="color.text.subtlest">
              {series ? `${series.code} · ${series.function} · ${series.sensitivity || 'unspecified'} sensitivity` : 'No retention series assigned yet'}
            </Text>
          </Stack>
          <Lozenge appearance={LOZENGE[d.state] || 'default'}>{d.stateLabel}</Lozenge>
        </Inline>

        {hold?.active ? (
          <SectionMessage appearance="warning" title="Legal hold in force">
            <Text>{hold.reason || 'No reason recorded.'}</Text>
            <Text size="small">
              Placed {String(hold.placedAt || '').slice(0, 10)}
              {hold.reviewOn ? ` · review on ${hold.reviewOn}` : ''}. Disposition is suspended.
            </Text>
          </SectionMessage>
        ) : null}

        {series ? (
          <Stack space="space.100">
            <Row label="Retention">
              <Text>
                {d.retentionLabel} from {d.triggerLabel}
                {d.dueDate ? ` · due ${d.dueDate}` : ''}
                {typeof d.daysRemaining === 'number' ? ` · ${d.daysRemaining >= 0 ? `${d.daysRemaining} days left` : `${Math.abs(d.daysRemaining)} days overdue`}` : ''}
              </Text>
            </Row>
            <Row label="Disposition">
              <Text>{d.actionLabel}</Text>
            </Row>
            <Row label="Basis">
              <Text size="small">{(series.citations || []).map((c) => c.ref).join('; ') || 'no citation in this schedule'}</Text>
            </Row>
          </Stack>
        ) : null}

        <SectionMessage appearance={d.state === 'DUE' ? 'warning' : 'information'} title={d.stateLabel}>
          <Text>{d.reason}</Text>
          <Text size="small">{d.nextStep}</Text>
        </SectionMessage>

        {notice ? (
          <SectionMessage appearance={notice.type === 'error' ? 'error' : 'success'} title={notice.type === 'error' ? 'Not recorded' : 'Recorded'}>
            <Text>{notice.text}</Text>
          </SectionMessage>
        ) : null}

        {!data.hasClassification ? (
          <Stack space="space.100">
            <Text weight="medium">Confirm the record series</Text>
            {candidates.length ? (
              candidates.map((candidate) => (
                <Inline key={candidate.code} space="space.100" alignBlock="center">
                  <Button
                    appearance="subtle"
                    isDisabled={busy !== null}
                    onClick={() =>
                      run('assignSeries', { code: candidate.code }, () => `Assigned ${candidate.code}.`)
                    }
                  >
                    {`${candidate.code} · ${candidate.series}`}
                  </Button>
                  <Text size="small" color="color.text.subtlest">{`${Math.round(candidate.confidence * 100)}%`}</Text>
                </Inline>
              ))
            ) : (
              <Text size="small">No candidates yet. Run the classifier, or search the schedule.</Text>
            )}
            <Inline space="space.100">
              <Button
                appearance="primary"
                isDisabled={busy !== null}
                onClick={() =>
                  run('classifyIssue', {}, (r) =>
                    r.status === 'CLASSIFIED' ? `Classified as ${r.best.code}.` : 'No confident match — choose a series above.',
                  )
                }
              >
                {busy === 'classifyIssue' ? 'Classifying…' : 'Classify this issue'}
              </Button>
            </Inline>
          </Stack>
        ) : (
          <Stack space="space.100">
            <Text weight="medium">Decide and record</Text>
            <Inline space="space.100">
              {DECISIONS.map((decision) => (
                <Button
                  key={decision.id}
                  appearance={d.state === 'DUE' && decision.id === d.action ? 'primary' : 'default'}
                  isDisabled={busy !== null || hold?.active}
                  onClick={() => setMode(mode === decision.id ? null : decision.id)}
                >
                  {decision.label}
                </Button>
              ))}
            </Inline>
            {hold?.active ? <Text size="small">Release the legal hold before recording a disposition.</Text> : null}

            {mode ? (
              <Stack space="space.100">
                <TextArea
                  value={rationale}
                  onChange={(e) => setRationale(e?.target?.value ?? '')}
                  placeholder="Why this decision? This is written to the issue and into the audit chain."
                />
                <Inline space="space.100">
                  <Button
                    appearance="primary"
                    isDisabled={busy !== null}
                    onClick={() =>
                      run(
                        'recordDecision',
                        { decision: mode, rationale, override: false },
                        (r) => `${r.decision.toUpperCase()} recorded${r.comment ? ` · comment ${r.comment.id}` : ''}.`,
                      )
                    }
                  >
                    {`Record ${mode}`}
                  </Button>
                  <Button appearance="subtle" onClick={() => setMode(null)}>Cancel</Button>
                </Inline>
              </Stack>
            ) : null}

            <Inline space="space.100">
              <Button appearance="subtle" isDisabled={busy !== null} onClick={() => run('classifyIssue', {}, () => 'Re-classified.')}>
                Re-classify
              </Button>
              {hold?.active ? (
                <Button
                  appearance="subtle"
                  isDisabled={busy !== null}
                  onClick={() => run('releaseHold', { reason: 'Released from the issue panel' }, () => 'Hold released.')}
                >
                  Release hold
                </Button>
              ) : (
                <Button appearance="subtle" isDisabled={busy !== null} onClick={() => setMode(mode === 'hold' ? null : 'hold')}>
                  Place hold
                </Button>
              )}
            </Inline>

            {mode === 'hold' ? (
              <Stack space="space.100">
                <TextArea
                  value={holdReason}
                  onChange={(e) => setHoldReason(e?.target?.value ?? '')}
                  placeholder="Matter or instruction behind the hold (for example litigation reference)."
                />
                <Button
                  appearance="primary"
                  isDisabled={busy !== null}
                  onClick={() => run('placeHold', { reason: holdReason }, () => 'Legal hold placed.')}
                >
                  Place legal hold
                </Button>
              </Stack>
            ) : null}
          </Stack>
        )}

        <Box>
          <Text size="small" color="color.text.subtlest">
            {`Audit chain ${file.audit.entries} entries · ${file.audit.chainValid ? 'verified' : 'BROKEN'} · head `}
            <Code>{`${file.audit.head.slice(0, 16)}…`}</Code>
          </Text>
          {file.audit.recent.slice(-3).map((entry) => (
            <Text key={entry.seq} size="small" color="color.text.subtlest">
              {`#${entry.seq} ${String(entry.at).slice(0, 16).replace('T', ' ')} · ${entry.action}`}
            </Text>
          ))}
        </Box>
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(<Panel />);
