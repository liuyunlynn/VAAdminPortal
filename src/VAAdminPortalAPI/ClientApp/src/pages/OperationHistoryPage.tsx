import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  Card,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  Title2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowLeftRegular, ChevronLeftRegular, ChevronRightRegular, OpenRegular, SearchRegular } from '@fluentui/react-icons';
import { getOperationHistory } from '../api/client';
import type { OperationHistoryEntry, OperationHistoryPage as HistoryPage } from '../api/types';
import SnapshotDialog from '../components/SnapshotDialog';

const useStyles = makeStyles({
  root: { minHeight: '100vh', backgroundColor: '#f5f5f5' },
  header: {
    display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 24px',
    color: '#fff', backgroundColor: '#5b5fc7',
  },
  back: { color: '#fff', ':hover': { color: '#fff', backgroundColor: 'rgba(255,255,255,.12)' } },
  content: {
    maxWidth: '1400px', margin: '0 auto', padding: '24px 28px',
    display: 'flex', flexDirection: 'column', gap: '16px',
  },
  filters: { display: 'flex', alignItems: 'end', gap: '12px', flexWrap: 'wrap' },
  appId: { width: '340px', maxWidth: '85vw' },
  card: { padding: '16px' },
  scroll: { overflowX: 'auto' },
  muted: { color: tokens.colorNeutralForeground3 },
  controls: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', padding: '16px' },
});

const SNAPSHOT_OPERATIONS = new Set(['Create', 'Update', 'Delete', 'Recreate']);
const APP_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type HistoryQuery = { appId: string; region: string };

export default function OperationHistoryPage() {
  const styles = useStyles();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const appIdParam = params.get('appId') ?? '';
  const regionParam = params.get('region') ?? '';
  const [appId, setAppId] = useState(appIdParam);
  const [region, setRegion] = useState(regionParam);
  const [query, setQuery] = useState<HistoryQuery | null>(null);
  const [pages, setPages] = useState<HistoryPage[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [selected, setSelected] = useState<OperationHistoryEntry | null>(null);
  const requestVersion = useRef(0);
  const currentPage = pages[pageIndex];

  useEffect(() => {
    setAppId(appIdParam);
    setRegion(regionParam);
    setQuery(appIdParam && regionParam ? { appId: appIdParam, region: regionParam } : null);
  }, [appIdParam, regionParam]);

  useEffect(() => {
    if (!query) {
      setPages([]);
      setPageIndex(0);
      setSelected(null);
      setError(null);
      setLoading(false);
      return;
    }
    const version = ++requestVersion.current;
    setPages([]);
    setPageIndex(0);
    setSelected(null);
    setError(null);
    setLoading(true);
    getOperationHistory(query.appId, query.region)
      .then((page) => {
        if (requestVersion.current !== version) return;
        setPages([page]);
      })
      .catch((requestError: unknown) => {
        if (requestVersion.current === version) {
          setError(requestError instanceof Error ? requestError.message : 'Failed to load operation history.');
        }
      })
      .finally(() => { if (requestVersion.current === version) setLoading(false); });
    return () => { requestVersion.current++; };
  }, [query]);

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    const next = { appId: appId.trim(), region: region.trim() };
    if (!APP_ID.test(next.appId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(next.appId) || !next.region) {
      setValidationError('Enter a valid app ID and region.');
      return;
    }
    setValidationError(null);
    if (next.appId === appIdParam && next.region === regionParam) {
      setQuery(next);
    } else {
      setParams(next);
    }
  };

  const previousPage = () => {
    if (loading || pageIndex === 0) return;
    setPageIndex(pageIndex - 1);
    setSelected(null);
    setError(null);
  };

  const nextPage = async () => {
    if (!query || !currentPage || loading) return;
    if (pageIndex + 1 < pages.length) {
      setPageIndex(pageIndex + 1);
      setSelected(null);
      setError(null);
      return;
    }
    if (!currentPage.continuationToken) return;
    const version = requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const page = await getOperationHistory(query.appId, query.region, currentPage.continuationToken);
      if (requestVersion.current !== version) return;
      setPages((current) => [...current, page]);
      setPageIndex(pageIndex + 1);
      setSelected(null);
    } catch (requestError) {
      if (requestVersion.current === version) {
        setError(requestError instanceof Error ? requestError.message : 'Failed to load the next history page.');
      }
    } finally {
      if (requestVersion.current === version) setLoading(false);
    }
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <Button className={styles.back} appearance="subtle" icon={<ArrowLeftRegular />} onClick={() => navigate('/dashboard')}>
          Dashboard
        </Button>
        <Title2>Operation history</Title2>
      </header>
      <main className={styles.content}>
        <Card className={styles.card}>
          <form className={styles.filters} onSubmit={search}>
            <Field label="App ID" required>
              <Input className={styles.appId} value={appId} onChange={(_, data) => setAppId(data.value)} placeholder="Application ID" />
            </Field>
            <Field label="Region" required>
              <Input value={region} onChange={(_, data) => setRegion(data.value)} placeholder="e.g. amer" />
            </Field>
            <Button type="submit" appearance="primary" icon={<SearchRegular />}>Search</Button>
          </form>
          <Text className={styles.muted}>History is returned for one region at a time.</Text>
          {validationError && <MessageBar intent="error"><MessageBarBody>{validationError}</MessageBarBody></MessageBar>}
        </Card>
        {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
        <Card className={styles.card}>
          <div className={styles.scroll}>
            <Table aria-label="Operation history">
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Time</TableHeaderCell>
                  <TableHeaderCell>Operation</TableHeaderCell>
                  <TableHeaderCell>Tenant</TableHeaderCell>
                  <TableHeaderCell>Actor</TableHeaderCell>
                  <TableHeaderCell>Version</TableHeaderCell>
                  <TableHeaderCell>Validation</TableHeaderCell>
                  <TableHeaderCell>Snapshots</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentPage?.value.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>{new Date(entry.occurredDateTime).toLocaleString()}</TableCell>
                    <TableCell>{entry.operationType}</TableCell>
                    <TableCell>{entry.tenantId || '—'}</TableCell>
                    <TableCell>{entry.actorUserId || entry.actorAppId || 'System'}</TableCell>
                    <TableCell>{entry.resourceVersion ?? '—'}</TableCell>
                    <TableCell>
                      {entry.afterValidationState
                        ? `${entry.beforeValidationState?.status ?? '—'} → ${entry.afterValidationState.status ?? '—'}`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      {SNAPSHOT_OPERATIONS.has(entry.operationType) && (
                        <Button appearance="subtle" icon={<OpenRegular />} onClick={() => setSelected(entry)}>
                          View snapshots
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!loading && query && currentPage && currentPage.value.length === 0 && !error && (
            <Text className={styles.muted}>No operations found in this page.</Text>
          )}
          {!query && <Text className={styles.muted}>Enter an app ID and region to search.</Text>}
          <div className={styles.controls} aria-label="Operation history pagination">
            {loading && <Spinner size="tiny" label="Loading operation history..." />}
            {currentPage && (
              <>
                <Button appearance="subtle" icon={<ChevronLeftRegular />} aria-label="Previous page"
                  disabled={loading || pageIndex === 0} onClick={previousPage} />
                <Text size={200}>Page {pageIndex + 1}</Text>
                <Button appearance="subtle" icon={<ChevronRightRegular />} aria-label="Next page"
                  disabled={loading || (pageIndex + 1 >= pages.length && !currentPage.continuationToken)}
                  onClick={nextPage} />
              </>
            )}
          </div>
        </Card>
      </main>
      {query && <SnapshotDialog entry={selected} appId={query.appId} region={query.region} onClose={() => setSelected(null)} />}
    </div>
  );
}
