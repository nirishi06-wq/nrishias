import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";

import { VisitForm } from "@/components/agent/client";
import { AgentSignIn } from "@/components/agent/sign-in";
import { CallBadge, SiteVisitBadge, fmtDate, lakhs, waNumber, wants } from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { currentAgent, isAgent } from "@/lib/agent-auth";
import { STATUSES, loadCustomers, todayIST } from "@/lib/customer-sheet";

export const metadata: Metadata = {
  title: "Update customer",
  robots: { index: false, follow: false },
};

export default function CustomerPage({ params }: PageProps<"/agent/customer/[row]">) {
  return (
    <main className="min-h-dvh bg-muted/40">
      <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}

async function Body({ params }: { params: PageProps<"/agent/customer/[row]">["params"] }) {
  const agent = await currentAgent();
  if (!agent) return <AgentSignIn />;

  const row = Number((await params).row);
  const result = await loadCustomers();
  const c = result.ok ? result.customers.find((x) => x.row === row) : undefined;
  const back = (
    <Button variant="ghost" size="sm" asChild className="-ml-2">
      <Link href="/agent">
        <ArrowLeft /> My customers
      </Link>
    </Button>
  );

  if (!result.ok || !c || (c.agent && !isAgent(c.agent, agent))) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-5">
        {back}
        <Card>
          <CardHeader>
            <CardTitle>{!result.ok ? "Could not read the Google Sheet" : !c ? "Customer not found" : "Not your customer"}</CardTitle>
            <CardDescription>
              {!result.ok ? result.message : !c ? "This row is empty now. The sheet may have changed; go back and open the customer again." : `This customer is handled by ${c.agent}.`}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const wa = waNumber(c.phone);
  const facts = [
    ["Looking for", wants(c)],
    ["Location", c.location],
    ["Budget", c.budget ? lakhs(c.budget) : ""],
    ["Size", c.sqft ? `${c.sqft.toLocaleString("en-IN")} sq ft` : ""],
    ["Entered", c.date ? fmtDate(c.date) : ""],
    ["Remark", c.remark],
  ].filter(([, v]) => v);

  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-5">
      {back}

      <Card className="gap-3">
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="font-serif text-2xl">{c.name}</CardTitle>
              <CardDescription>{c.phone || "No phone number"}</CardDescription>
            </div>
            <CallBadge call={c.call} />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <SiteVisitBadge c={c} />
          {facts.length > 0 && (
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {c.visitFeedback && (
            <p>
              <span className="text-muted-foreground">Visit feedback: </span>
              {c.visitFeedback}
            </p>
          )}
          {c.notes && (
            <p className="rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Notes so far: </span>
              {c.notes}
            </p>
          )}
          {wa && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" asChild>
                <a href={`tel:+${wa}`}>
                  <Phone /> Call
                </a>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                  <MessageCircle /> WhatsApp
                </a>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Update after the call or visit</CardTitle>
          <CardDescription>Saves straight into the Google Sheet, then shows on both dashboards.</CardDescription>
        </CardHeader>
        <CardContent>
          <VisitForm
            today={todayIST()}
            statuses={c.status && !STATUSES.includes(c.status) ? [...STATUSES, c.status] : STATUSES}
            d={{
              row: c.row,
              name: c.name,
              phone: c.phone,
              siteVisit: c.siteVisit,
              siteVisitDate: c.siteVisitDate ?? "",
              visitFeedback: c.visitFeedback,
              call: c.call,
              status: c.status,
              followUp: c.followUp ?? "",
              followUpTime: c.followUpTime ?? "",
            }}
          />
        </CardContent>
      </Card>

      {c.lastUpdated && <p className="text-center text-xs text-muted-foreground">Last updated {c.lastUpdated}</p>}
    </div>
  );
}
