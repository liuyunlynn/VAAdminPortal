import { useEffect, useMemo, useState } from 'react';
import {
  Body1,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  MessageBar,
  MessageBarBody,
  Spinner,
  Subtitle2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { getOperation } from '../api/client';
import type { OperationHistoryDetail, OperationHistoryEntry } from '../api/types';
import { compareSnapshots } from './snapshotComparison';

const useStyles = makeStyles({
  surface: { maxWidth: '1200px', width: '95vw' },
  columns: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '16px',
    '@media (max-width: 700px)': { gridTemplateColumns: '1fr' },
  },
  column: { minWidth: 0 },
  code: {
    overflow: 'auto',
    maxHeight: '60vh',
    padding: '12px',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    fontFamily: 'Consolas, monospace',
    fontSize: '12px',
  },
  removed: { backgroundColor: tokens.colorPaletteRedBackground2 },
  added: { backgroundColor: tokens.colorPaletteGreenBackground2 },
});

export default function SnapshotDialog({
  entry,
  appId,
  region,
  onClose,
}: {
  entry: OperationHistoryEntry | null;
  appId: string;
  region: string;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [detail, setDetail] = useState<OperationHistoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!entry) return;
    let active = true;
    setDetail(null);
    setError(null);
    setLoading(true);
    getOperation(appId, region, entry.id)
      .then((result) => { if (active) setDetail(result); })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Failed to load snapshots.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [entry, appId, region]);

  const comparison = useMemo(() => {
    if (!detail) return null;
    return compareSnapshots(detail.beforeSnapshot, detail.afterSnapshot);
  }, [detail]);

  return (
    <Dialog open={entry !== null} onOpenChange={(_, data) => { if (!data.open) onClose(); }}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>Registration snapshots</DialogTitle>
          <DialogContent>
            {loading && <Spinner label="Loading snapshots..." />}
            {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
            {comparison && detail && (
              <>
                <Body1>Removed lines are red; added lines are green.</Body1>
                {comparison.warning && (
                  <MessageBar intent="warning"><MessageBarBody>{comparison.warning}</MessageBarBody></MessageBar>
                )}
                <div className={styles.columns}>
                  {(['before', 'after'] as const).map((side) => {
                    const snapshot = side === 'before' ? detail.beforeSnapshot : detail.afterSnapshot;
                    return (
                      <div className={styles.column} key={side}>
                        <Subtitle2>{side === 'before' ? 'Before' : 'After'}</Subtitle2>
                        {snapshot === null ? <Body1>No snapshot</Body1> : (
                          <pre className={styles.code} aria-label={`${side} snapshot`}>
                            {comparison.changes
                              ? comparison.changes.map((change, index) => {
                                if (side === 'before' && change.added) return null;
                                if (side === 'after' && change.removed) return null;
                                return (
                                  <span
                                    key={index}
                                    className={change.removed ? styles.removed : change.added ? styles.added : undefined}
                                  >
                                    {change.value}
                                  </span>
                                );
                              })
                              : comparison[side]}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </DialogContent>
          <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
