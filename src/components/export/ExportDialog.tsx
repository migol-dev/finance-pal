import { Download, FileSpreadsheet, FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MONTHS, type Transaction } from "@/lib/finance";
import type { ExportPrivacyOptions } from "@/lib/export";
import { cn } from "@/lib/utils";
import {
  useExportAction,
  type AnnualSummaryPayload,
  type ExportFormat,
  type ExportScope,
  type PdfSectionsState,
} from "./useExportAction";

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultFormat?: ExportFormat;
  defaultScope?: ExportScope;
  filteredTransactions?: Transaction[];
  annualSummary?: AnnualSummaryPayload;
}

function FormatToggle({
  format,
  onChange,
}: {
  format: ExportFormat;
  onChange: (next: ExportFormat) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Formato</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange("csv")}
          className={cn(
            "flex items-center justify-center gap-2 h-10 rounded-xl border text-xs font-semibold transition active:scale-[0.98]",
            format === "csv"
              ? "border-primary bg-primary/10 text-primary"
              : "border-[#E4E0D8] dark:border-white/10 text-muted-foreground hover:text-foreground"
          )}
        >
          <FileSpreadsheet className="size-4" strokeWidth={1.75} />
          CSV (Excel)
        </button>
        <button
          type="button"
          onClick={() => onChange("pdf")}
          className={cn(
            "flex items-center justify-center gap-2 h-10 rounded-xl border text-xs font-semibold transition active:scale-[0.98]",
            format === "pdf"
              ? "border-primary bg-primary/10 text-primary"
              : "border-[#E4E0D8] dark:border-white/10 text-muted-foreground hover:text-foreground"
          )}
        >
          <FileText className="size-4" strokeWidth={1.75} />
          PDF mensual
        </button>
      </div>
    </div>
  );
}

function ScopeSelector({
  scope,
  format,
  hasFilteredScope,
  onChange,
}: {
  scope: ExportScope;
  format: ExportFormat;
  hasFilteredScope: boolean;
  onChange: (next: ExportScope) => void;
}) {
  if (format === "pdf") return null;
  const options: { key: ExportScope; label: string; show: boolean }[] = [
    { key: "filtered", label: "Vista filtrada", show: hasFilteredScope },
    { key: "month", label: "Mes activo", show: true },
    { key: "annual", label: "Resumen anual", show: true },
  ];

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Alcance</p>
      <div className="flex flex-wrap gap-1.5">
        {options
          .filter((opt) => opt.show)
          .map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => onChange(opt.key)}
              className={cn(
                "px-3 py-1.5 rounded-lg border text-xs font-medium transition active:scale-[0.98]",
                scope === opt.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-[#E4E0D8] dark:border-white/10 text-muted-foreground hover:text-foreground"
              )}
            >
              {opt.label}
            </button>
          ))}
      </div>
    </div>
  );
}

function PdfSectionsToggle({
  sections,
  onChange,
}: {
  sections: PdfSectionsState;
  onChange: (next: PdfSectionsState) => void;
}) {
  const rows: { key: keyof PdfSectionsState; label: string }[] = [
    { key: "categories", label: "Incluir categorías de gasto" },
    { key: "budgets", label: "Incluir presupuestos vs real" },
    { key: "movements", label: "Incluir principales movimientos" },
  ];

  return (
    <div className="space-y-2 border-t border-[#E4E0D8] dark:border-white/10 pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Secciones del PDF</p>
      {rows.map((row) => (
        <label key={row.key} className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
          <Checkbox
            checked={sections[row.key]}
            onCheckedChange={(v) => onChange({ ...sections, [row.key]: Boolean(v) })}
          />
          <span>{row.label}</span>
        </label>
      ))}
    </div>
  );
}

function PrivacyToggles({
  privacy,
  onChange,
}: {
  privacy: ExportPrivacyOptions;
  onChange: (next: ExportPrivacyOptions) => void;
}) {
  const items: { key: keyof ExportPrivacyOptions; label: string }[] = [
    { key: "hideAmounts", label: "Modo privado (ocultar montos)" },
    { key: "excludeNotes", label: "Omitir notas y beneficiarios" },
    { key: "anonymizeAccounts", label: "Anonimizar nombres de cuentas y perfil" },
  ];

  const handleToggle = (key: keyof ExportPrivacyOptions, checked: boolean) => {
    if (key === "excludeNotes") {
      onChange({ ...privacy, excludeNotes: checked, excludePayee: checked });
      return;
    }
    if (key === "anonymizeAccounts") {
      onChange({ ...privacy, anonymizeAccounts: checked, excludeProfileName: checked });
      return;
    }
    onChange({ ...privacy, [key]: checked });
  };

  return (
    <div className="space-y-2 border-t border-[#E4E0D8] dark:border-white/10 pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Privacidad</p>
      {items.map((item) => (
        <label key={item.key} className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
          <Checkbox
            checked={Boolean(privacy[item.key])}
            onCheckedChange={(v) => handleToggle(item.key, Boolean(v))}
          />
          <span>{item.label}</span>
        </label>
      ))}
    </div>
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  defaultFormat = "csv",
  defaultScope = "month",
  filteredTransactions,
  annualSummary,
}: ExportDialogProps) {
  const state = useExportAction({
    defaultFormat,
    defaultScope,
    filteredTransactions,
    annualSummary,
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-card p-6">
        <DialogHeader>
          <DialogTitle className="font-display-v2 text-xl font-normal">Exportar reporte</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Periodo activo: {MONTHS[state.activeMonth]} {state.activeYear}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <FormatToggle format={state.format} onChange={state.setFormat} />
          <ScopeSelector
            scope={state.scope}
            format={state.format}
            hasFilteredScope={state.hasFilteredScope}
            onChange={state.setScope}
          />
          {state.format === "pdf" && (
            <PdfSectionsToggle sections={state.pdfSections} onChange={state.setPdfSections} />
          )}
          <PrivacyToggles privacy={state.privacy} onChange={state.setPrivacy} />
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl text-xs">
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={state.exporting}
            onClick={() => void state.handleExport()}
            className="rounded-xl text-xs gap-1.5"
          >
            <Download className="size-3.5" strokeWidth={1.75} />
            {state.exporting ? "Generando..." : "Exportar archivo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
