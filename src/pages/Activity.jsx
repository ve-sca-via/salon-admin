import { useGetRecentActivityQuery } from '../services/api/adminApi';
import { ActivityFeed } from '../components/common/ActivityFeed';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';

/** Opened from the dashboard. The endpoint has no paging, so this is all there is. */
export const Activity = () => {
  const { data, isLoading, error, refetch } = useGetRecentActivityQuery({ limit: 100 });

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Recent activity" subtitle="Latest 100 events, not showing sign-ins" />
      <Card>
        <ActivityFeed activities={data?.data} isLoading={isLoading} error={data ? undefined : error} onRetry={refetch} />
      </Card>
    </div>
  );
};
