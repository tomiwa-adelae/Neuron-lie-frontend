'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  FileVideo2,
  Loader2,
  MapPin,
  MapPinOff,
  Paperclip,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { School } from '@/lib/types';

const PERIMETER_CONDITIONS = ['Good', 'Fair', 'Poor', 'Absent'] as const;
const ROAD_CONDITIONS = ['Good', 'Fair', 'Poor', 'Impassable'] as const;
const RATING_LABELS: Record<number, string> = {
  1: 'Very Low',
  2: 'Low',
  3: 'Moderate',
  4: 'High',
  5: 'Critical',
};

const ACCEPTED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'video/mp4',
  'video/quicktime',
];
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type GpsStatus = 'idle' | 'capturing' | 'captured' | 'denied' | 'unavailable';

function gpsBadgeVariant(status: GpsStatus) {
  if (status === 'captured') return 'default' as const;
  if (status === 'denied' || status === 'unavailable') return 'destructive' as const;
  return 'secondary' as const;
}

export function SubmitForm() {
  const { user } = useAuth();
  const router = useRouter();

  const [schools, setSchools] = useState<School[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolFilter, setSchoolFilter] = useState('');

  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('idle');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const [clientId] = useState(() => crypto.randomUUID());
  const [schoolId, setSchoolId] = useState('');
  const [perimeterCondition, setPerimeterCondition] = useState('');
  const [securityGuard, setSecurityGuard] = useState(false);
  const [distanceKm, setDistanceKm] = useState('');
  const [roadCondition, setRoadCondition] = useState('');
  const [hasIncident, setHasIncident] = useState(false);
  const [incidentDescription, setIncidentDescription] = useState('');
  const [vulnerabilityRating, setVulnerabilityRating] = useState('');
  const [observations, setObservations] = useState('');

  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [uploadWarning, setUploadWarning] = useState('');

  useEffect(() => {
    if (!user?.lgaId) return;
    api.schools
      .findAll(user.lgaId)
      .then(setSchools)
      .catch(() => setError('Failed to load school list. Please refresh.'))
      .finally(() => setSchoolsLoading(false));
  }, [user?.lgaId]);

  const captureGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('unavailable');
      return;
    }
    setGpsStatus('capturing');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setGpsStatus('captured');
      },
      () => setGpsStatus('denied'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }, []);

  useEffect(() => {
    queueMicrotask(captureGps);
  }, [captureGps]);

  // Object URLs for image previews — created fresh when files change, revoked on next render cycle
  const filePreviews = useMemo(
    () => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null)),
    [files],
  );
  useEffect(() => {
    return () => {
      filePreviews.forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, [filePreviews]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(e.target.files ?? []);
    e.target.value = ''; // allow re-selecting the same file
    const rejected = incoming.filter(
      (f) => !ACCEPTED_MIME.includes(f.type) || f.size > MAX_FILE_BYTES,
    );
    if (rejected.length) {
      setError(
        `${rejected.length} file(s) skipped — only JPEG, PNG, WEBP, HEIC images and MP4/MOV videos under 50 MB are accepted.`,
      );
    }
    const valid = incoming.filter(
      (f) => ACCEPTED_MIME.includes(f.type) && f.size <= MAX_FILE_BYTES,
    );
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => `${f.name}-${f.size}`));
      return [...prev, ...valid.filter((f) => !existing.has(`${f.name}-${f.size}`))];
    });
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  const filteredSchools = schoolFilter.trim()
    ? schools.filter((s) =>
        `${s.name} ${s.code}`.toLowerCase().includes(schoolFilter.toLowerCase()),
      )
    : schools;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolId) { setError('Please select a school.'); return; }
    if (!perimeterCondition) { setError('Please select a perimeter condition.'); return; }
    if (!roadCondition) { setError('Please select a road access condition.'); return; }
    if (!vulnerabilityRating) { setError('Please select a vulnerability rating.'); return; }
    if (!coords) {
      setError('GPS location is required. Allow location access and try again.');
      return;
    }
    setError('');
    setPending(true);
    try {
      const result = await api.inspections.create({
        clientId,
        schoolId,
        perimeterSecurityCondition: perimeterCondition,
        securityGuardPresent: securityGuard,
        distanceToSecurityPostKm: parseFloat(distanceKm),
        roadAccessCondition: roadCondition,
        securityIncidentLast60Days: hasIncident,
        securityIncidentDescription: hasIncident ? incidentDescription : undefined,
        vulnerabilityRating: Number(vulnerabilityRating),
        observations: observations.trim() || undefined,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });

      // Upload media files sequentially after inspection is created
      if (files.length > 0) {
        const failed: string[] = [];
        setUploadProgress({ current: 0, total: files.length });
        for (let i = 0; i < files.length; i++) {
          try {
            await api.inspections.uploadMedia(result.id, files[i]);
          } catch {
            failed.push(files[i].name);
          }
          setUploadProgress({ current: i + 1, total: files.length });
        }
        if (failed.length) {
          setUploadWarning(
            `${failed.length} photo(s) could not be uploaded: ${failed.join(', ')}`,
          );
        }
      }

      setSubmittedId(result.id);
    } catch (err) {
      const raw =
        err instanceof ApiClientError ? err.message : 'Submission failed. Please try again.';
      setError(Array.isArray(raw) ? (raw as string[]).join(' ') : raw);
    } finally {
      setPending(false);
      setUploadProgress(null);
    }
  }

  function resetForm() {
    setSchoolId('');
    setSchoolFilter('');
    setPerimeterCondition('');
    setSecurityGuard(false);
    setDistanceKm('');
    setRoadCondition('');
    setHasIncident(false);
    setIncidentDescription('');
    setVulnerabilityRating('');
    setObservations('');
    setFiles([]);
    setError('');
    setUploadWarning('');
    setSubmittedId(null);
    captureGps();
  }

  if (submittedId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card>
          <CardHeader className="text-center">
            <div className="mb-2 flex justify-center">
              <CheckCircle2 className="size-10 text-primary" />
            </div>
            <CardTitle>Inspection submitted</CardTitle>
            <CardDescription>
              Ref: <span className="font-mono text-xs">{submittedId}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {uploadWarning && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {uploadWarning}
              </p>
            )}
            <Button onClick={resetForm} className="w-full">
              Submit another inspection
            </Button>
            <Button variant="outline" onClick={() => router.push('/history')}>
              View my submissions
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold">Submit Inspection</h1>
        <p className="text-sm text-muted-foreground">
          {user?.firstName} {user?.lastName} &mdash;{' '}
          {new Date().toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {/* ── School & Location ──────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">School & Location</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>School</Label>
              <Input
                placeholder="Filter by name or code…"
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                disabled={schoolsLoading}
              />
              <Select onValueChange={setSchoolId} value={schoolId}>
                <SelectTrigger disabled={schoolsLoading}>
                  <SelectValue
                    placeholder={schoolsLoading ? 'Loading schools…' : 'Select school'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {filteredSchools.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      {schoolsLoading ? 'Loading…' : 'No schools match'}
                    </div>
                  ) : (
                    filteredSchools.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}{' '}
                        <span className="text-muted-foreground">({s.code})</span>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant={gpsBadgeVariant(gpsStatus)} className="gap-1.5">
                {gpsStatus === 'captured' ? (
                  <MapPin className="size-3" />
                ) : (
                  <MapPinOff className="size-3" />
                )}
                {gpsStatus === 'idle' && 'Waiting for location…'}
                {gpsStatus === 'capturing' && 'Capturing GPS…'}
                {gpsStatus === 'captured' &&
                  `${coords!.latitude.toFixed(5)}, ${coords!.longitude.toFixed(5)}`}
                {gpsStatus === 'denied' && 'Location access denied'}
                {gpsStatus === 'unavailable' && 'Geolocation not available'}
              </Badge>
              {gpsStatus === 'capturing' && (
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              )}
              {(gpsStatus === 'denied' || gpsStatus === 'unavailable') && (
                <Button type="button" variant="ghost" size="sm" onClick={captureGps}>
                  Retry
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Physical Security ──────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Physical Security</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="perimeter">Perimeter security condition</Label>
              <Select onValueChange={setPerimeterCondition} value={perimeterCondition}>
                <SelectTrigger id="perimeter">
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  {PERIMETER_CONDITIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
              <Label htmlFor="guard" className="cursor-pointer">
                Security guard on site
              </Label>
              <Switch
                id="guard"
                checked={securityGuard}
                onCheckedChange={setSecurityGuard}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="distance">
                Distance to nearest security post (km)
              </Label>
              <Input
                id="distance"
                type="number"
                min="0"
                step="0.1"
                placeholder="e.g. 2.5"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="road">Road access condition</Label>
              <Select onValueChange={setRoadCondition} value={roadCondition}>
                <SelectTrigger id="road">
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  {ROAD_CONDITIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* ── Security Incidents ─────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Security Incidents</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
              <Label htmlFor="incident" className="cursor-pointer">
                Incident reported in the last 60 days
              </Label>
              <Switch
                id="incident"
                checked={hasIncident}
                onCheckedChange={setHasIncident}
              />
            </div>
            {hasIncident && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="incidentDesc">Describe the incident</Label>
                <Textarea
                  id="incidentDesc"
                  placeholder="Briefly describe what happened…"
                  value={incidentDescription}
                  onChange={(e) => setIncidentDescription(e.target.value)}
                  required
                  rows={3}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── Vulnerability Assessment ───────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Vulnerability Assessment</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Vulnerability rating</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                spacing={0}
                value={vulnerabilityRating}
                onValueChange={(val) => setVulnerabilityRating(val)}
                className="w-full"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <ToggleGroupItem
                    key={n}
                    value={String(n)}
                    className="flex-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {n}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <p className="text-xs text-muted-foreground">
                {vulnerabilityRating
                  ? RATING_LABELS[Number(vulnerabilityRating)]
                  : '1 = Very Low → 5 = Critical'}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="observations">
                Observations{' '}
                <span className="text-xs text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="observations"
                placeholder="Any additional notes about the school's security situation…"
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* ── Photos & Videos ────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Photos & Videos</CardTitle>
            <CardDescription>
              Optional — attach evidence photos or short video clips. JPEG, PNG,
              WEBP, HEIC, MP4, MOV · max 50 MB each.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {/* Hidden native input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_MIME.join(',')}
              className="hidden"
              onChange={handleFileChange}
            />

            {files.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <Paperclip className="size-5" />
                <span>Tap to add photos or videos</span>
              </button>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {files.map((file, i) => (
                    <div key={`${file.name}-${file.size}-${i}`} className="relative group">
                      {filePreviews[i] ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={filePreviews[i]!}
                          alt={file.name}
                          className="aspect-square w-full rounded-md object-cover"
                        />
                      ) : (
                        <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-muted text-muted-foreground">
                          <FileVideo2 className="size-6" />
                          <span className="px-1 text-center text-[10px] leading-tight line-clamp-2">
                            {file.name}
                          </span>
                        </div>
                      )}
                      {/* Size badge */}
                      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 py-0.5 text-[10px] text-white">
                        {formatBytes(file.size)}
                      </span>
                      {/* Remove button */}
                      <button
                        type="button"
                        onClick={() => removeFile(i)}
                        className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                        aria-label={`Remove ${file.name}`}
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full gap-2"
                >
                  <Paperclip className="size-3.5" />
                  Add more
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Button
          type="submit"
          size="lg"
          disabled={pending || !coords || !schoolId}
          className="w-full"
        >
          {pending && uploadProgress ? (
            <>
              <Loader2 className="animate-spin" />
              Uploading {uploadProgress.current}/{uploadProgress.total}…
            </>
          ) : pending ? (
            <>
              <Loader2 className="animate-spin" /> Submitting…
            </>
          ) : (
            'Submit inspection'
          )}
        </Button>
      </form>
    </div>
  );
}
