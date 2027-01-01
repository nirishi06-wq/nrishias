import { AgentLogin } from "@/components/agent/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The sign-in card shown on every employee dashboard page until the agent signs in. */
export function AgentSignIn() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm items-center px-4">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="font-serif text-2xl">5 Star Real Estate</CardTitle>
          <CardDescription>Employee dashboard. Sign in with the username and password you were given.</CardDescription>
        </CardHeader>
        <CardContent>
          <AgentLogin />
        </CardContent>
      </Card>
    </div>
  );
}
