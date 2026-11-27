"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Mail, Phone, Trash } from "lucide-react";
import { toast } from "sonner";

import { deleteLead, updateLead } from "@/app/actions/leads";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, LEAD_STATUSES, STATUS_STYLES, type Lead, type LeadStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";

type Props = {
  lead: Lead | null;
  onClose: () => void;
};

export function LeadSheet({ lead, onClose }: Props) {
  return (
    <Sheet open={!!lead} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {/* Re-mount the editor per lead so its fields start from that lead's values. */}
        {lead && <LeadEditor key={lead.id} lead={lead} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function LeadEditor({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [followUp, setFollowUp] = useState(lead.next_follow_up ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const dirty =
    status !== lead.status || followUp !== (lead.next_follow_up ?? "") || notes !== (lead.notes ?? "");

  function save() {
    startSaving(async () => {
      const res = await updateLead({
        id: lead.id,
        status,
        next_follow_up: followUp || null,
        notes: notes || null,
      });
      if (res.ok) toast.success("Lead updated");
      else toast.error("Couldn't save changes", { description: res.error });
    });
  }

  function remove() {
    startDeleting(async () => {
      const res = await deleteLead(lead.id);
      if (res.ok) {
        toast.success("Lead deleted");
        setConfirmOpen(false);
        onClose();
      } else {
        toast.error("Couldn't delete lead", { description: res.error });
      }
    });
  }

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="font-serif text-xl">{lead.name}</SheetTitle>
        <SheetDescription>Received {formatDate(lead.created_at, true)}</SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        <dl className="grid gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <Detail label="Phone">
            {lead.phone ? (
              <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1.5 hover:underline">
                <Phone className="size-3.5" /> {lead.phone}
              </a>
            ) : (
              "—"
            )}
          </Detail>
          <Detail label="Email">
            {lead.email ? (
              <a
                href={`mailto:${lead.email}`}
                className="inline-flex items-center gap-1.5 break-all hover:underline"
              >
                <Mail className="size-3.5 shrink-0" /> {lead.email}
              </a>
            ) : (
              "—"
            )}
          </Detail>
          <Detail label="Property">{lead.property_interest || "—"}</Detail>
          <Detail label="Budget">{lead.budget || "—"}</Detail>
        </dl>

        <div className="grid gap-2">
          <Label htmlFor="lead-status">Pipeline status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as LeadStatus)}>
            <SelectTrigger id="lead-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  <span className={cn("size-2 rounded-full", STATUS_STYLES[s].dot)} />
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="lead-follow-up">Next follow-up</Label>
          <div className="flex gap-2">
            <Input
              id="lead-follow-up"
              type="date"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
            />
            {followUp && (
              <Button type="button" variant="ghost" onClick={() => setFollowUp("")}>
                Clear
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="lead-notes">Call notes</Label>
          <Textarea
            id="lead-notes"
            rows={8}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What was discussed, preferences, next steps…"
            className="min-h-40"
          />
        </div>
      </div>

      <SheetFooter className="flex-row items-center justify-between border-t">
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" className="text-destructive hover:text-destructive">
              <Trash /> Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this lead?</AlertDialogTitle>
              <AlertDialogDescription>
                {lead.name} will be removed permanently. Use this for spam or duplicate inquiries.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={deleting}
                onClick={(e) => {
                  e.preventDefault();
                  remove();
                }}
              >
                {deleting && <LoaderCircle className="animate-spin" />}
                Delete lead
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Button type="button" onClick={save} disabled={!dirty || saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </SheetFooter>
    </>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
