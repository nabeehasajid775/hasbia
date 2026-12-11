"use client";

import { useActionState, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/Avatar";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/ui/form";
import { PROFILE_COLORS } from "@/lib/spaces/meta";
import { updateProfile } from "./actions";
import { signOut } from "../(auth)/actions";

type Props = {
  profile: { id: string; display_name: string; bio: string; color: string; avatar_path: string | null; email: string };
  avatarUrl: string | null;
};

/** Square-crops and shrinks a photo in the browser to a 512px JPEG before upload. */
async function toAvatarJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 512, 512);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.88));
}

export function ProfileForm({ profile, avatarUrl }: Props) {
  const [state, action] = useActionState(updateProfile, undefined);
  const [name, setName] = useState(profile.display_name);
  const [color, setColor] = useState(profile.color);
  const [preview, setPreview] = useState<string | null>(avatarUrl);
  const [avatarPath, setAvatarPath] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith("image/")) return setUploadError("That isn't an image.");
    setUploading(true);
    try {
      const blob = await toAvatarJpeg(file);
      const path = `avatars/${profile.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("space-media").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      setPreview(URL.createObjectURL(blob));
      setAvatarPath(path);
    } catch (e) {
      setUploadError(`Upload failed: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar person={{ display_name: name, color, avatar_url: preview }} size={88} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="btn btn-ghost px-4 py-2 text-sm">
              {uploading ? "Uploading…" : preview ? "Change photo" : "Add a photo"}
            </button>
            {preview && (
              <button type="button" onClick={() => { setPreview(null); setAvatarPath(""); }} className="text-sm font-bold text-ink-soft hover:underline">
                Remove
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" data-testid="avatar-input" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </div>
        {uploadError && <FormMessage state={{ error: uploadError }} />}
        {avatarPath !== undefined && <input type="hidden" name="avatar_path" value={avatarPath} />}
        <Field label="Your name">
          <input name="display_name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required className={inputClass} />
        </Field>
        <Field label="A little about you" hint="Optional, up to 160 characters.">
          <textarea name="bio" defaultValue={profile.bio} maxLength={160} rows={2} className={inputClass} placeholder="Coffee first, then memories ☕" />
        </Field>
        <div>
          <span className="mb-2 block text-sm font-bold">Your colour</span>
          <div className="flex flex-wrap gap-2">
            {PROFILE_COLORS.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" aria-label={`Colour ${c}`} />
                <span className="block h-9 w-9 rounded-full ring-offset-2 transition peer-checked:ring-[3px] peer-checked:ring-ink" style={{ background: c }} />
              </label>
            ))}
          </div>
        </div>
        <p className="text-sm text-ink-faint">Signed in as {profile.email}</p>
        <FormMessage state={state} />
        <SubmitButton disabled={uploading} pendingText="Saving…" className="btn btn-primary px-6 py-3">Save profile</SubmitButton>
      </form>
      <form action={signOut} className="border-t border-ink/5 pt-5">
        <SubmitButton className="btn btn-ghost px-5 py-2.5" pendingText="Signing out…">Sign out</SubmitButton>
      </form>
    </div>
  );
}
