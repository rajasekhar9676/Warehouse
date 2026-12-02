"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, UserCircle, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Dubai",
  "Australia/Sydney",
];

export function SettingsClient({
  business,
  user,
  canManageBusiness,
}: {
  business: {
    name: string;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    timezone: string;
  };
  user: {
    name: string;
    email: string;
    phone: string | null;
  };
  canManageBusiness: boolean;
}) {
  const router = useRouter();

  // Business state
  const [bizName, setBizName] = useState(business.name);
  const [ownerName, setOwnerName] = useState(business.ownerName);
  const [bizEmail, setBizEmail] = useState(business.email);
  const [bizPhone, setBizPhone] = useState(business.phone);
  const [bizAddress, setBizAddress] = useState(business.address);
  const [timezone, setTimezone] = useState(business.timezone);
  const [savingBiz, setSavingBiz] = useState(false);
  const [bizMessage, setBizMessage] = useState<string | null>(null);
  const [bizError, setBizError] = useState<string | null>(null);

  // Profile state
  const [userName, setUserName] = useState(user.name);
  const [userPhone, setUserPhone] = useState(user.phone || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  async function handleSaveBusiness(e: React.FormEvent) {
    e.preventDefault();
    setSavingBiz(true);
    setBizMessage(null);
    setBizError(null);
    const res = await fetch("/api/business", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: bizName,
        ownerName,
        email: bizEmail,
        phone: bizPhone,
        address: bizAddress,
        timezone,
      }),
    });
    const data = await res.json();
    setSavingBiz(false);
    if (!res.ok) {
      setBizError(data.error || "Failed to update business settings");
      return;
    }
    setBizMessage("Business settings saved.");
    router.refresh();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage(null);
    setProfileError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: userName,
        phone: userPhone,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      }),
    });
    const data = await res.json();
    setSavingProfile(false);
    if (!res.ok) {
      setProfileError(data.error || "Failed to update profile");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setProfileMessage("Profile updated.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings &amp; Profile</h1>
        <p className="text-sm text-slate-500">
          Manage your business workspace preferences and personal user profile.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCircle className="h-5 w-5 text-slate-700" />
              User Profile
            </CardTitle>
            <CardDescription>Signed in as {user.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {profileError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {profileError}
                </div>
              )}
              {profileMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  {profileMessage}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input value={userName} onChange={(e) => setUserName(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={userPhone} onChange={(e) => setUserPhone(e.target.value)} />
              </div>

              <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Current Password</Label>
                  <Input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Required to change password"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>New Password</Label>
                  <Input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 characters"
                  />
                </div>
              </div>

              <Button type="submit" disabled={savingProfile}>
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                Update Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-slate-700" />
              Business Workspace Settings
            </CardTitle>
            <CardDescription>
              {canManageBusiness
                ? "Configure company details and local display timezone."
                : "Only the Workspace Owner can modify business settings."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveBusiness} className="space-y-4">
              {bizError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {bizError}
                </div>
              )}
              {bizMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  {bizMessage}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Business Name</Label>
                  <Input
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    disabled={!canManageBusiness}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Owner Name</Label>
                  <Input
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    disabled={!canManageBusiness}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Business Email</Label>
                  <Input
                    type="email"
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                    disabled={!canManageBusiness}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input
                    value={bizPhone}
                    onChange={(e) => setBizPhone(e.target.value)}
                    disabled={!canManageBusiness}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Business Address</Label>
                <Textarea
                  rows={2}
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                  disabled={!canManageBusiness}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Local Display Timezone</Label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  disabled={!canManageBusiness}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-50"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              {canManageBusiness && (
                <Button type="submit" disabled={savingBiz}>
                  {savingBiz && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Business Settings
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
