"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { updateProfileAction, type ProfileActionState } from "@/features/profiles/actions";

interface ProfileSettingsFormProps {
  initialValues: {
    displayName: string;
    username: string;
    bio: string;
  };
}

const INITIAL_STATE: ProfileActionState = { status: "idle" };

export function ProfileSettingsForm({ initialValues }: ProfileSettingsFormProps) {
  const [state, formAction, isPending] = useActionState(updateProfileAction, INITIAL_STATE);
  const { toast } = useToast();

  useEffect(() => {
    if (state.status === "success" && state.message) {
      toast({ title: "Profile updated", description: state.message, variant: "success" });
    } else if (state.status === "error" && state.message) {
      toast({ title: "Could not save profile", description: state.message, variant: "error" });
    }
  }, [state, toast]);

  const currentUsername = state.username ?? initialValues.username;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Public contributor profile</CardTitle>
        <CardDescription>
          This information appears on your public recipes and contributor page. Your private Google
          email is never displayed publicly.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-5" noValidate>
          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="rounded-[10px] border border-destructive/30 bg-destructive-surface px-4 py-3 text-sm text-destructive"
            >
              {state.message}
            </div>
          ) : null}

          <FormField
            id="displayName"
            label="Display name"
            required
            hint="Shown as the contributor name on your published recipes."
            error={state.fieldErrors?.displayName}
          >
            <Input
              id="displayName"
              name="displayName"
              defaultValue={initialValues.displayName}
              maxLength={60}
              required
              aria-invalid={Boolean(state.fieldErrors?.displayName)}
              aria-describedby={
                state.fieldErrors?.displayName ? "displayName-error" : "displayName-hint"
              }
            />
          </FormField>

          <FormField
            id="username"
            label="Username"
            required
            hint="Lowercase letters, numbers, and underscores (3–24 characters)."
            error={state.fieldErrors?.username}
          >
            <Input
              id="username"
              name="username"
              defaultValue={currentUsername}
              maxLength={24}
              required
              autoCapitalize="none"
              autoCorrect="off"
              aria-invalid={Boolean(state.fieldErrors?.username)}
              aria-describedby={state.fieldErrors?.username ? "username-error" : "username-hint"}
            />
          </FormField>

          <FormField
            id="bio"
            label="Bio"
            hint="Optional short introduction (up to 280 characters)."
            error={state.fieldErrors?.bio}
          >
            <Textarea
              id="bio"
              name="bio"
              defaultValue={initialValues.bio}
              maxLength={280}
              rows={4}
              aria-invalid={Boolean(state.fieldErrors?.bio)}
              aria-describedby={state.fieldErrors?.bio ? "bio-error" : "bio-hint"}
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              href={`/users/${currentUsername}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              View public profile
              <ExternalLink className="size-4" aria-hidden="true" />
            </Link>

            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
