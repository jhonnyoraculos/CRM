import type { ChangeEvent, FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { updateMyProfile } from "../services/crmStore";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

const initialsFromName = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.readAsDataURL(file);
  });

export function Profile() {
  const { user, updateUser } = useAuth();
  const [nickname, setNickname] = useState("");
  const [avatarData, setAvatarData] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    if (!user) return;
    setNickname(user.nickname ?? "");
    setAvatarData(user.avatarUrl ?? "");
    setAvatarError(false);
  }, [user]);

  const previewName = (nickname.trim() || user?.name || "Usuario").trim();
  const initials = useMemo(() => initialsFromName(previewName), [previewName]);

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setSaved(false);

    if (!file.type.startsWith("image/")) {
      setError("Selecione um arquivo de imagem valido.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setError("A imagem deve ter no maximo 2MB.");
      event.target.value = "";
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      setAvatarData(dataUrl);
      setAvatarError(false);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao processar imagem",
      );
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);

    try {
      const updated = await updateMyProfile({
        nickname: nickname.trim() || null,
        avatarUrl: avatarData || null,
      });
      updateUser(updated);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao salvar perfil",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm xl:col-span-2">
        <h2 className="text-xl font-semibold text-slate-900">Perfil do vendedor</h2>
        <p className="text-sm text-slate-600 mt-1">
          Defina seu nickname e foto para aparecer no CRM.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Nickname
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder="Ex: Leo Vendas"
              className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-brand-navy focus:outline-none"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            Foto de perfil
            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
              onChange={(event) => void handleAvatarChange(event)}
              className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:px-3 file:py-2 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
            <span className="mt-1 block text-xs text-slate-500">PNG, JPG, WEBP ou GIF ate 2MB.</span>
          </label>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-brand-navy text-white font-semibold hover:bg-brand-navy-light transition disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar perfil"}
            </button>

            <button
              type="button"
              onClick={() => setAvatarData("")}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition"
            >
              Remover foto
            </button>

            {saved && <span className="text-sm text-emerald-600">Perfil atualizado.</span>}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h3 className="text-sm uppercase tracking-wide text-slate-500 font-semibold">Preview</h3>
        <div className="mt-4 flex items-center gap-3">
          {avatarData.trim() && !avatarError ? (
            <img
              src={avatarData.trim()}
              alt="Foto de perfil"
              className="h-14 w-14 rounded-full border border-slate-200 object-cover bg-white"
              onError={() => setAvatarError(true)}
            />
          ) : (
            <div className="h-14 w-14 rounded-full border border-slate-200 bg-brand-navy text-white flex items-center justify-center font-semibold">
              {initials}
            </div>
          )}
          <div>
            <div className="font-semibold text-slate-900">{previewName}</div>
            <div className="text-sm text-slate-500">{user.email}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
