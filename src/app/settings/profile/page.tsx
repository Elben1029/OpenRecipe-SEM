import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionDeniedState } from "@/components/shared/state-views";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentViewer } from "@/lib/permissions";
import { ProfileSettingsForm } from "@/features/profiles/components/profile-settings-form";
import { SignOutButton } from "@/features/profiles/components/sign-out-button";
import { AvatarUploader } from "@/features/media/components/avatar-uploader";

export const metadata: Metadata = {
  title: "Profile settings",
  robots: { index: false, follow: false },
};

export default async function ProfileSettingsPage() {
  const viewer = await getCurrentViewer();

  if (!viewer) {
    redirect("/login?returnTo=/settings/profile");
  }

  if (viewer.status !== "active") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Account restricted"
          description="Your account is currently suspended and cannot edit profile settings or publish content."
          showSignIn={false}
        />
      </Container>
    );
  }

  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Account"
        title="Profile settings"
        description="Manage how your contributor identity appears across OpenRecipe."
      />

      <Card>
        <CardHeader>
          <CardTitle>Profile photo</CardTitle>
          <CardDescription>Displayed on your public contributor profile.</CardDescription>
        </CardHeader>
        <CardContent>
          <AvatarUploader displayName={viewer.displayName} initialAvatarKey={viewer.avatarKey} />
        </CardContent>
      </Card>

      <ProfileSettingsForm
        initialValues={{
          displayName: viewer.displayName,
          username: viewer.username,
          bio: viewer.bio ?? "",
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle>Session</CardTitle>
          <CardDescription>
            Sign out of OpenRecipe on this device. You can continue browsing public recipes as a
            guest.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignOutButton />
        </CardContent>
      </Card>
    </Container>
  );
}
