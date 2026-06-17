'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  MapPin,
  Plus,
  Shield,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiClientError } from '@/lib/api';
import type { InspectionListItem, PageMeta } from '@/lib/types';

const PAGE_SIZE = 15;

const RATING_LABELS: Record<number, string> = {
  1: 'Very Low',
  2: 'Low',
  3: 'Moderate',
  4: 'High',
  5: 'Critical',
};

function ratingVariant(rating: number): 'secondary' | 'outline' | 'destructive' {
  if (rating <= 2) return 'secondary';
  if (rating === 3) return 'outline';
  return 'destructive';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryList() {
  const [items, setItems] = useState<InspectionListItem[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const { data, meta: m } = await api.inspections.findAll({ page, pageSize: PAGE_SIZE });
        if (!cancelled) {
          setItems(data);
          setMeta(m);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiClientError ? err.message : 'Failed to load inspections.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    queueMicrotask(load);
    return () => { cancelled = true; };
  }, [page]);

  const totalPages = meta ? Math.ceil(meta.total / PAGE_SIZE) : 1;

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">My Inspections</h1>
          {meta && !loading && (
            <p className="text-sm text-muted-foreground">
              {meta.total} {meta.total === 1 ? 'submission' : 'submissions'} total
            </p>
          )}
        </div>
        <Button asChild size="sm">
          <Link href="/submit">
            <Plus className="size-4" />
            New
          </Link>
        </Button>
      </div>

      {/* Error */}
      {error && (
        <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <div className="flex gap-2 pt-1">
                    <Skeleton className="h-5 w-20" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && items.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <ClipboardList className="size-10 text-muted-foreground" />
          <div>
            <p className="font-medium">No inspections yet</p>
            <p className="text-sm text-muted-foreground">
              Submit your first inspection to see it here.
            </p>
          </div>
          <Button asChild>
            <Link href="/submit">Submit inspection</Link>
          </Button>
        </div>
      )}

      {/* List */}
      {!loading && items.length > 0 && (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              <CardContent className="p-4">
                {/* School name + code */}
                <div className="mb-1 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium leading-tight">{item.school.name}</p>
                    <p className="text-xs text-muted-foreground">{item.school.code}</p>
                  </div>
                  <Badge
                    variant={ratingVariant(item.vulnerabilityRating)}
                    className="shrink-0 gap-1"
                  >
                    <Shield className="size-3" />
                    {RATING_LABELS[item.vulnerabilityRating]}
                  </Badge>
                </div>

                {/* Meta row */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CalendarDays className="size-3" />
                    {formatDate(item.submittedAt)}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3" />
                    {item.perimeterSecurityCondition} perimeter
                  </span>
                  {item.securityIncidentLast60Days && (
                    <span className="flex items-center gap-1 text-destructive">
                      <AlertTriangle className="size-3" />
                      Incident reported
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className="size-4" />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
