"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MembershipStatus, Role } from "@prisma/client";
import { UserPlus, Copy, Check, Loader2, Shield } from "lucide-react";
import { getRoleLabel } from "@/lib/rbac";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MemberRow {
  id: string;
  role: Role;
  status: MembershipStatus;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
}

interface InvitationRow {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export function EmployeesClient({
  currentUserId,
  initialMembers,
  initialInvitations,
}: {
  currentUserId: string;
  initialMembers: MemberRow[];
  initialInvitations: InvitationRow[];
}) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [invitations, setInvitations] = useState(initialInvitations);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("STAFF");
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviting(true);
    setError(null);
    setInviteLink(null);

    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, role }),
    });
    const data = await res.json();
    setInviting(false);

    if (!res.ok) {
      setError(data.error || "Could not send invitation");
      return;
    }

    setInvitations((prev) => [data.invitation, ...prev]);
    setInviteLink(data.inviteUrl);
    setName("");
    setEmail("");
    router.refresh();
  }

  async function handleUpdateMember(
    memberId: string,
    patch: { role?: Role; status?: "ACTIVE" | "SUSPENDED" }
  ) {
    setError(null);
    const res = await fetch(`/api/employees/${memberId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Update failed");
      return;
    }
    setMembers((prev) => prev.map((m) => (m.id === memberId ? data.membership : m)));
    router.refresh();
  }

  async function copyLink() {
    if (!inviteLink) return;
    await navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Employees &amp; Access Control
        </h1>
        <p className="text-sm text-slate-500">
          Invite team members and manage workspace roles (Owner, Warehouse Manager, Warehouse Staff).
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-slate-700" />
            Invite Employee
          </CardTitle>
          <CardDescription>
            Generate an isolated workspace invitation link with a specific role.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleInvite} className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohan Verma"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rohan@company.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="STAFF">Warehouse Staff</option>
                <option value="MANAGER">Warehouse Manager</option>
                <option value="OWNER">Owner / Admin</option>
              </select>
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={inviting}>
                {inviting && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Invite
              </Button>
            </div>
          </form>

          {inviteLink && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-900">
                  Invitation Link Ready (share with employee):
                </p>
                <p className="truncate font-mono text-xs text-emerald-800">{inviteLink}</p>
              </div>
              <Button size="sm" variant="outline" onClick={copyLink}>
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy Link"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-slate-700" />
            Workspace Members ({members.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 pr-4">Employee</th>
                <th className="py-3 pr-4">Email</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {m.user.name}
                    {m.user.id === currentUserId && (
                      <span className="ml-2 text-xs text-slate-400">(You)</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{m.user.email}</td>
                  <td className="py-3 pr-4">
                    <select
                      value={m.role}
                      onChange={(e) => handleUpdateMember(m.id, { role: e.target.value as Role })}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium"
                    >
                      <option value="OWNER">{getRoleLabel("OWNER")}</option>
                      <option value="MANAGER">{getRoleLabel("MANAGER")}</option>
                      <option value="STAFF">{getRoleLabel("STAFF")}</option>
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant={m.status === "ACTIVE" ? "success" : "destructive"}>
                      {m.status}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    {m.user.id !== currentUserId && (
                      <Button
                        size="sm"
                        variant={m.status === "ACTIVE" ? "outline" : "success"}
                        onClick={() =>
                          handleUpdateMember(m.id, {
                            status: m.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                          })
                        }
                      >
                        {m.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending Invitations ({invitations.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100 text-sm">
              {invitations.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-slate-900">{inv.name}</p>
                    <p className="text-xs text-slate-500">{inv.email}</p>
                  </div>
                  <Badge variant="info">{getRoleLabel(inv.role)}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
