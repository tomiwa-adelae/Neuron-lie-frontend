'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Pencil,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Lga, Role, UpdateUserInput, UserStatus, UserSummary, Zone } from '@/lib/types';

const ROLE_LABELS: Record<Role, string> = {
  LIE: 'Local Inspector',
  ZONAL_COORD: 'Zonal Coordinator',
  EMIS_OFFICER: 'EMIS Officer',
  EXEC_VIEW: 'Executive Viewer',
  SYS_ADMIN: 'System Admin',
};

const ALL_ROLES: Role[] = ['LIE', 'ZONAL_COORD', 'EMIS_OFFICER', 'EXEC_VIEW', 'SYS_ADMIN'];
const ALL_STATUSES: UserStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

function roleBadgeVariant(role: Role): 'default' | 'secondary' | 'outline' | 'destructive' {
  if (role === 'SYS_ADMIN') return 'destructive';
  if (role === 'LIE') return 'secondary';
  return 'outline';
}

function statusBadgeVariant(status: UserStatus): 'default' | 'secondary' | 'destructive' {
  if (status === 'APPROVED') return 'default';
  if (status === 'REJECTED') return 'destructive';
  return 'secondary';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ── Pending Approvals Tab ───────────────────────────────────────────────────

function PendingTab() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actioning, setActioning] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await api.users.findPending();
        if (!cancelled) setUsers(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof ApiClientError ? err.message : 'Failed to load pending users.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    queueMicrotask(load);
    return () => { cancelled = true; };
  }, []);

  async function handleAction(id: string, action: 'approve' | 'reject') {
    setActioning(id);
    try {
      if (action === 'approve') await api.users.approve(id);
      else await api.users.reject(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Action failed. Please try again.');
    } finally {
      setActioning(null);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <Skeleton className="mb-2 h-5 w-1/2" />
              <Skeleton className="mb-3 h-4 w-2/3" />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-8 w-20" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
    );
  }

  if (users.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-14 text-center">
        <CheckCircle2 className="size-9 text-primary" />
        <div>
          <p className="font-medium">All clear</p>
          <p className="text-sm text-muted-foreground">No registrations waiting for approval.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {users.map((u) => (
        <Card key={u.id}>
          <CardContent className="p-4">
            <div className="mb-0.5 flex items-start justify-between gap-2">
              <p className="font-medium leading-tight">
                {u.firstName} {u.lastName}
              </p>
              <span className="text-xs text-muted-foreground">{formatDate(u.createdAt)}</span>
            </div>
            <p className="mb-1 text-sm text-muted-foreground">{u.email}</p>
            {u.phoneNumber && (
              <p className="mb-2 text-xs text-muted-foreground">{u.phoneNumber}</p>
            )}
            <div className="flex items-center gap-2 pt-1">
              <Button
                size="sm"
                onClick={() => handleAction(u.id, 'approve')}
                disabled={actioning === u.id}
                className="gap-1.5"
              >
                {actioning === u.id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <UserCheck className="size-3.5" />
                )}
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAction(u.id, 'reject')}
                disabled={actioning === u.id}
                className="gap-1.5 text-destructive hover:text-destructive"
              >
                <UserX className="size-3.5" />
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── Edit User Dialog ────────────────────────────────────────────────────────

interface EditDialogProps {
  user: UserSummary;
  zones: Zone[];
  lgas: Lga[];
  currentUserId: string;
  onSave: (updated: UserSummary) => void;
  onClose: () => void;
}

function EditDialog({ user, zones, lgas, currentUserId, onSave, onClose }: EditDialogProps) {
  const [role, setRole] = useState<Role>(user.role);
  const [lgaId, setLgaId] = useState(user.lgaId ?? '');
  const [zoneId, setZoneId] = useState(user.zoneId ?? '');
  const [isActive, setIsActive] = useState(user.isActive);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isSelf = user.id === currentUserId;

  async function handleSave() {
    const input: UpdateUserInput = { role, isActive };
    if (role === 'LIE') input.lgaId = lgaId;
    if (role === 'ZONAL_COORD') input.zoneId = zoneId;

    setSaving(true);
    setError('');
    try {
      const updated = await api.users.update(user.id, input);
      onSave(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Edit — {user.firstName} {user.lastName}
          </DialogTitle>
        </DialogHeader>

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-role">Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as Role)}
              disabled={isSelf}
            >
              <SelectTrigger id="edit-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALL_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isSelf && (
              <p className="text-xs text-muted-foreground">You cannot change your own role.</p>
            )}
          </div>

          {role === 'LIE' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-lga">Assigned LGA</Label>
              <Select value={lgaId} onValueChange={setLgaId}>
                <SelectTrigger id="edit-lga">
                  <SelectValue placeholder="Select LGA" />
                </SelectTrigger>
                <SelectContent>
                  {lgas.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {role === 'ZONAL_COORD' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-zone">Assigned Zone</Label>
              <Select value={zoneId} onValueChange={setZoneId}>
                <SelectTrigger id="edit-zone">
                  <SelectValue placeholder="Select zone" />
                </SelectTrigger>
                <SelectContent>
                  {zones.map((z) => (
                    <SelectItem key={z.id} value={z.id}>
                      {z.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
            <Label htmlFor="edit-active" className="cursor-pointer">
              Account active
            </Label>
            <Switch
              id="edit-active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={isSelf}
            />
          </div>
          {isSelf && (
            <p className="-mt-2 text-xs text-muted-foreground">
              You cannot deactivate your own account.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── All Users Tab ───────────────────────────────────────────────────────────

interface UsersTabProps {
  zones: Zone[];
  lgas: Lga[];
  currentUserId: string;
}

function UsersTab({ zones, lgas, currentUserId }: UsersTabProps) {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<UserStatus | 'ALL'>('ALL');
  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const params: { role?: Role; status?: UserStatus } = {};
        if (roleFilter !== 'ALL') params.role = roleFilter;
        if (statusFilter !== 'ALL') params.status = statusFilter;
        const data = await api.users.findAll(params);
        if (!cancelled) setUsers(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof ApiClientError ? err.message : 'Failed to load users.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    queueMicrotask(load);
    return () => { cancelled = true; };
  }, [roleFilter, statusFilter]);

  function handleSaved(updated: UserSummary) {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    setEditingUser(null);
  }

  return (
    <>
      {/* Filters */}
      <div className="mb-4 flex gap-2">
        <Select
          value={roleFilter}
          onValueChange={(v) => setRoleFilter(v as Role | 'ALL')}
        >
          <SelectTrigger className="flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All roles</SelectItem>
            {ALL_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as UserStatus | 'ALL')}
        >
          <SelectTrigger className="flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {ALL_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col gap-2">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-4 w-48" />
                    <div className="flex gap-2">
                      <Skeleton className="h-5 w-16" />
                      <Skeleton className="h-5 w-16" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-16" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-14 text-center">
          <XCircle className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No users match the selected filters.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {users.map((u) => (
            <Card key={u.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium leading-tight">
                      {u.firstName} {u.lastName}
                    </p>
                    <p className="mb-2 truncate text-sm text-muted-foreground">{u.email}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={roleBadgeVariant(u.role)}>
                        {ROLE_LABELS[u.role]}
                      </Badge>
                      <Badge variant={statusBadgeVariant(u.status)}>
                        {u.status.charAt(0) + u.status.slice(1).toLowerCase()}
                      </Badge>
                      {!u.isActive && (
                        <Badge variant="outline" className="text-muted-foreground">
                          Inactive
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingUser(u)}
                    className="shrink-0"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editingUser && (
        <EditDialog
          user={editingUser}
          zones={zones}
          lgas={lgas}
          currentUserId={currentUserId}
          onSave={handleSaved}
          onClose={() => setEditingUser(null)}
        />
      )}
    </>
  );
}

// ── Root Panel ──────────────────────────────────────────────────────────────

export function AdminPanel() {
  const { user } = useAuth();

  const [zones, setZones] = useState<Zone[]>([]);
  const [lgas, setLgas] = useState<Lga[]>([]);
  const [pendingCount, setPendingCount] = useState(0);

  // Load reference data (zones, LGAs, pending count) once
  useEffect(() => {
    if (!user) return;
    Promise.all([
      api.zones.findAll(),
      api.lgas.findAll(),
      api.users.findPending(),
    ]).then(([z, l, pending]) => {
      setZones(z);
      setLgas(l);
      setPendingCount(pending.length);
    }).catch(() => {});
  }, [user]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold">User Management</h1>
        <p className="text-sm text-muted-foreground">
          Review registrations and manage user access
        </p>
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="mb-4 w-full">
          <TabsTrigger value="pending" className="flex-1 gap-1.5">
            Pending
            {pendingCount > 0 && (
              <Badge variant="destructive" className="h-4 min-w-4 px-1 text-[10px]">
                {pendingCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="users" className="flex-1">
            All Users
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          <PendingTab />
        </TabsContent>

        <TabsContent value="users">
          {user && (
            <UsersTab zones={zones} lgas={lgas} currentUserId={user.id} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
