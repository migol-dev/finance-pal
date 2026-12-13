import { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DELETE_ACCOUNT_CONFIRMATION,
  deleteCurrentAccount,
} from "@/services/accountDeletion.service";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userEmail?: string | null;
  onDeleted: () => void;
}

export function DeleteAccountDialog({
  open,
  onOpenChange,
  userEmail,
  onDeleted,
}: DeleteAccountDialogProps) {
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isConfirmationValid = confirmation.trim() === DELETE_ACCOUNT_CONFIRMATION;

  const handleClose = (nextOpen: boolean) => {
    if (submitting) return;
    if (!nextOpen) {
      setConfirmation("");
      setPassword("");
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmationValid || submitting) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      await deleteCurrentAccount({
        confirmation: confirmation.trim(),
        password: password.trim() || undefined,
      });
      setConfirmation("");
      setPassword("");
      onOpenChange(false);
      onDeleted();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo completar la eliminación de la cuenta.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="rounded-2xl max-w-[92vw] w-[420px] p-6 border border-destructive/30 bg-card shadow-2xl">
        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-xl bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
              <AlertTriangle className="size-5" />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-base font-extrabold tracking-tight text-destructive">
                Eliminar cuenta permanentemente
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                Esta acción elimina tus cuentas, movimientos, metas, deudas, comprobantes y tu usuario en la nube. No se puede deshacer.
                {userEmail ? ` Cuenta: ${userEmail}.` : ""}
              </DialogDescription>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="delete-account-confirmation"
              className="text-xs font-semibold text-foreground block"
            >
              Escribe <span className="font-mono text-destructive">{DELETE_ACCOUNT_CONFIRMATION}</span>
            </label>
            <Input
              id="delete-account-confirmation"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={DELETE_ACCOUNT_CONFIRMATION}
              autoComplete="off"
              disabled={submitting}
              className="h-10 rounded-xl font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="delete-account-password"
              className="text-xs font-semibold text-foreground block"
            >
              Contraseña actual (opcional si iniciaste sesión hace menos de 10 min con Google/OAuth)
            </label>
            <Input
              id="delete-account-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña actual"
              autoComplete="current-password"
              disabled={submitting}
              className="h-10 rounded-xl text-xs"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs text-destructive font-medium"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
              disabled={submitting}
              className="flex-1 h-10 rounded-xl text-xs font-semibold"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isConfirmationValid || submitting}
              className="flex-1 h-10 rounded-xl text-xs font-bold gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <Trash2 className="size-4" />
                  Confirmar eliminación
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
