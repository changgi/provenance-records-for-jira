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
  TextArea,
  Tag,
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

const FILTERS = [
  { id: null, label: 'All' },
  { id: 'DUE', label: 'Due' },
  { id: 'DUE_SOON', label: 'Due soon' },
  { id: 'ON_HOLD', label: 'On hold' },
  { id: 'UNCLASSIFIED', label: 'Unclassified' },
];

function Stat({ value, label }) {
  return (
    <Box>
      <Text size="large" weight="bold">{String(value)}</Text>
      <Text size="small" color="color.text.subtlest">{label}</Text>
    </Box>
  );
}

function Register() {
  const [summary, setSummary] = useState(null);
  const [filter, setFilter] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (state) => {
    try {
      const result = await invoke('getRegister', { state: state || null });
      if (!result?.ok) {
        setError(result?.message || 'Could not read the register.');
        return;
      }
      setSummary(result.summary);
      setError(null);
    } catch (e) {
      setError(e?.message || 'Could not read the register.');
    }
  }, []);

  useEffect(() => {
    load(filter);
  }, [load, filter]);

  if (error) {
    return (
      <Box padding="space.400">
        <SectionMessage appearance="error" title="The register could not be read">
          <Text>{error}</Text>
        </SectionMessage>
      </Box>
    );
  }

  if (!summary) {
    return (
      <Box padding="space.400">
        <Spinner label="Building the register" />
      </Box>
    );
  }

  const t = summary.totals;

  const doImport = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const parsed = JSON.parse(importText);
      const result = await invoke('importSchedule', { schedule: parsed });
      if (result?.ok) {
        setNotice({ type: 'success', text: `Imported ${result.entries} series (${result.scheduleId}).` });
        setImportText('');
        setShowImport(false);
        await load(filter);
      } else {
        setNotice({ type: 'error', text: (result?.problems || ['Import failed.']).slice(0, 5).join(' · ') });
      }
    } catch (e) {
      setNotice({ type: 'error', text: `Could not read that JSON: ${e?.message || 'invalid input'}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box padding="space.400">
      <Stack space="space.300">
        <Stack space="space.050">
          <Heading size="medium">Records register</Heading>
          <Text>
            {`Every issue this app tracks, as of ${summary.asOf}. Numbers come from the app's own record store, so each row is traceable to an audit chain.`}
          </Text>
        </Stack>

        <Inline space="space.400">
          <Stat value={t.records} label="records tracked" />
          <Stat value={`${t.coveragePct}%`} label="classified" />
          <Stat value={t.due} label="due now" />
          <Stat value={t.dueSoon} label={`due ≤ ${summary.settings.reviewWindowDays}d`} />
          <Stat value={t.onHold} label="on legal hold" />
          <Stat value={t.disposed} label="disposed" />
          <Stat value={t.auditBreaks} label="audit breaks" />
        </Inline>

        {notice ? (
          <SectionMessage appearance={notice.type === 'error' ? 'error' : 'success'} title={notice.type === 'error' ? 'Import rejected' : 'Done'}>
            <Text>{notice.text}</Text>
          </SectionMessage>
        ) : null}

        <Inline space="space.100">
          {FILTERS.map((option) => (
            <Button
              key={option.label}
              appearance={filter === option.id ? 'primary' : 'subtle'}
              onClick={() => setFilter(option.id)}
            >
              {option.label}
            </Button>
          ))}
        </Inline>

        <Stack space="space.050">
          {summary.rows.length === 0 ? (
            <SectionMessage appearance="information" title="Nothing here yet">
              <Text>
                {t.records === 0
                  ? 'Open a Jira issue and use the Provenance Records panel to classify it. Rows appear here immediately.'
                  : 'No records match this filter.'}
              </Text>
            </SectionMessage>
          ) : (
            summary.rows.slice(0, 100).map((row) => (
              <Inline key={row.issueKey} space="space.150" alignBlock="center">
                <Box>
                  <Text weight="medium">{row.issueKey}</Text>
                </Box>
                <Box>
                  <Text size="small">{row.series ? `${row.seriesCode} · ${row.series}` : 'Unclassified'}</Text>
                </Box>
                <Lozenge appearance={LOZENGE[row.state] || 'default'}>{row.stateLabel}</Lozenge>
                <Text size="small" color="color.text.subtlest">
                  {row.dueDate ? `due ${row.dueDate}` : row.hold ? 'hold' : ''}
                </Text>
                {row.hold ? <Tag text={`HOLD · ${String(row.hold.reason || '').slice(0, 40)}`} /> : null}
              </Inline>
            ))
          )}
        </Stack>

        <Stack space="space.100">
          <Heading size="small">By function</Heading>
          {summary.byFunction.map((bucket) => (
            <Inline key={bucket.function} space="space.150">
              <Text size="small">{bucket.function}</Text>
              <Text size="small" color="color.text.subtlest">
                {`${bucket.total} record(s) · ${bucket.due} due · ${bucket.hold} on hold · ${bucket.permanent} permanent`}
              </Text>
            </Inline>
          ))}
        </Stack>

        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center">
            <Text size="small" color="color.text.subtlest">
              {`Schedule: ${summary.schedule.title} (${summary.schedule.scheduleId} v${summary.schedule.version}, ${summary.schedule.jurisdiction})`}
            </Text>
            <Button appearance="subtle" onClick={() => setShowImport(!showImport)}>
              {showImport ? 'Close' : 'Import your schedule'}
            </Button>
          </Inline>
          {showImport ? (
            <Stack space="space.100">
              <Text size="small">
                Paste your organisation's retention schedule as JSON with an `entries` array. Each entry needs code, function, series, retention.period, disposition, keywords and basis. A bad entry is rejected with the reason.
              </Text>
              <TextArea value={importText} onChange={(e) => setImportText(e?.target?.value ?? '')} placeholder='{"scheduleId":"org-frs-2026","entries":[…] }' />
              <Button appearance="primary" isDisabled={busy} onClick={doImport}>
                {busy ? 'Validating…' : 'Validate and import'}
              </Button>
            </Stack>
          ) : null}
        </Stack>
      </Stack>
    </Box>
  );
}

ForgeReconciler.render(<Register />);
