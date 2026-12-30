import { contactEmail } from "@/lib/contact";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Database, Cookie, Globe, UserCheck, Mail, Clock, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { SEO } from "@/components/shared/SEO";

const sections = [
  {
    id: "introduction",
    icon: Shield,
    title: "Introduction",
    content: `ZeroGraph ("we," "our," or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our carbon tracking and sustainability platform.

Direct enquiries and support requests store your message and contact details for follow-up. Aggregate page counters record daily totals without a visitor ID. Authorized operators can review enquiries, organization names and subscription records. Inventory recovery snapshots stay in the project database for 30 days and scheduled monthly drafts for up to 400 days.

Browser workspaces and demo edits are saved in local storage on this browser profile. They are separate from your account and remain on the device after you sign out. Delete a browser workspace from Settings or clear site data to remove it. Signed-in organization records are stored in Supabase.

By accessing or using our services, you agree to this Privacy Policy. If you do not agree with our policies, please do not use our platform.`,
  },
  {
    id: "data-collection",
    icon: Database,
    title: "Information We Collect",
    content: `**Account and billing information**
• Name, email address and company details you provide
• Organization membership, invitations and permissions
• Billing references and subscription status. When checkout is available, Razorpay collects payment credentials on its hosted checkout. ZeroGraph does not store card or UPI credentials.

**Inventory and reporting information**
• Facility and activity details, dates, quantities, units and emission factors
• Notes, supporting files, supplier responses and report versions
• Review decisions and the history of changes to organization records

**Communications and technical information**
The contact form prepares a draft in your email app. When you send it, the recipient receives your message and the contact details you include. Hosting and authentication services may process network and device information, such as an IP address, when you connect.`,
  },
  {
    id: "data-use",
    icon: UserCheck,
    title: "How We Use Your Information",
    content: `ZeroGraph uses account information to sign you in, manage invitations, apply organization permissions and display subscription status. Your chosen workspace determines where inventory entries are stored.

Activity records are used to calculate emissions, create reports and generate the files you export. Evidence and review information help the organization document its decisions and check report versions.

We may also use information to respond to enquiries, provide account notifications, prevent unauthorized access, enforce the terms of service and comply with applicable law.`,
  },
  {
    id: "cookies",
    icon: Cookie,
    title: "Cookies & Browser Storage",
    content: `Your browser can store sign-in session information, workspace selections and local activity records. The web app may cache files that help it load. Third-party sign-in and payment services may use their own cookies or storage when you open them.

You can manage cookies and site data in browser settings. Clearing site data can sign you out and permanently remove browser-only records. Download a backup of your local workspace first. Clearing site data does not erase organization records stored online.`,
  },
  {
    id: "data-sharing",
    icon: Globe,
    title: "Information Sharing & Disclosure",
    content: `We may share your information in the following circumstances:

**Service Providers**
Supabase provides authentication and organization storage. Google processes sign-in requests when you choose that option. Razorpay processes payments when you use its checkout. Hosting and email providers may process the information needed to deliver the service.

**Organization access**
Organization members can see records according to their permissions. See Data Security below for details of invited reviewers and public report checks.

**Regulatory Authorities**
We may disclose information to comply with:
• Legal obligations and court orders
• Government or regulatory requests
• Environmental reporting requirements

**Business Transfers**
In the event of a merger, acquisition, or sale, your information may be transferred as part of business assets.

**With Your Consent**
We may share information for other purposes with your explicit consent.`,
  },
  {
    id: "gdpr",
    icon: Lock,
    title: "Your Privacy Rights",
    content: `Your rights depend on applicable law. Where the EU General Data Protection Regulation (GDPR) applies, these rights may include the following.

**Right to Access**
Request a copy of the personal data we hold about you.

**Right to Rectification**
Request correction of inaccurate or incomplete data.

**Right to Erasure**
Request deletion of your personal data under certain circumstances.

**Right to Restriction**
Request limitation of how we process your data.

**Right to Data Portability**
Receive your data in a structured, machine-readable format.

**Right to Object**
Object to processing based on legitimate interests or for marketing purposes.

**Right to Withdraw Consent**
Withdraw consent at any time where processing is based on consent.

**Right to Lodge a Complaint**
File a complaint with a supervisory authority if you believe your rights have been violated.

To exercise any of these rights, contact us at ${contactEmail}.`,
  },
  {
    id: "data-retention",
    icon: Clock,
    title: "Data Retention",
    content: `You control browser-only workspaces and downloaded copies. Deleting a browser workspace in Settings removes it from that browser. Keep backups and downloaded files secure and delete copies you no longer need.

Organization records are stored separately. Activity history, previous reports and supporting evidence may remain after a member leaves or an entry changes. Closing an account and removing an organization’s records are separate actions.

You may request access to or deletion of your data, subject to applicable retention requirements. Identify the account and the records involved. Please do not send passwords, invitation codes or sensitive files by email.`,
  },
  {
    id: "security",
    icon: Shield,
    title: "Data Security",
    content: `Organization records are stored in Supabase and accessed over HTTPS. A shared workspace requires an active session verified by an email link or Google. The database checks organization membership and role permissions on each request.

Administrators can see the email addresses of members and invitees. Invitation codes are valid for 48 hours and are tied to the invited email. Administrators can change access and revoke membership. Role changes and activity edits are recorded in an organization audit log. Removing a draft from the inventory does not remove the audit entry.

Reporting workspaces store uploaded evidence, report versions, approver and preparer emails, and partner responses. Editing an activity or replacing a file does not delete historical submissions. Remove unrelated personal information before uploading. Administrators can grant an external reviewer access to a specific issued report and its linked evidence for up to 30 days. Suppliers can submit information to the requesting organization. Access can be withdrawn. Previously downloaded copies remain with the recipient.

Anyone who has the report ID can check its issue date, financial year, version, status, technical fingerprints, signature and whether a qualifying statement is on file. The registry omits the company name, email addresses, documents and totals. When you select a PDF on the verification page, the file check runs in your browser.

Keep sign-in links and invitation codes private. Sign out on shared devices. Browser workspaces, backups, and downloaded reports remain on the device after sign-out. Removing a member prevents further access through the service but cannot recall previously downloaded files.`,
  },
  {
    id: "contact",
    icon: Mail,
    title: "Contact Us",
    content: `For privacy questions and requests, contact ${contactEmail}. Include the account email address, the relevant organization and the action you are requesting.`,
  },
];

export default function PrivacyPolicy() {
  const lastUpdated = "20 December 2026";

  return (
    <div className="min-h-screen bg-background">
      <SEO title="Privacy Policy" url="/privacy" description="See how ZeroGraph handles browser workspaces, organization records, report checks, payment information and privacy requests." />
      <PublicHeader />

      {/* Hero Section */}
      <section className="relative py-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-transparent" />
        <div className="container relative">
          <div
            className="text-center max-w-3xl mx-auto"
          >
            <Badge variant="outline" className="mb-4 border-primary/30 text-primary">
              Legal
            </Badge>
            <h1 className="text-4xl md:text-5xl font-display font-bold mb-6">
              Privacy Policy
            </h1>
            <p className="text-xl text-muted-foreground mb-4">
              Learn what stays in your browser, who can access organization records and how to make a privacy request.
            </p>
            <p className="text-sm text-muted-foreground">
              Updated {lastUpdated}
            </p>
          </div>
        </div>
      </section>

      {/* Table of Contents */}
      <section className="py-8 container">
        <div
        >
          <Card className="max-w-3xl mx-auto border-border/50">
            <CardContent className="p-6">
              <h2 className="font-semibold text-foreground mb-4">Table of Contents</h2>
              <nav className="grid sm:grid-cols-2 gap-2">
                {sections.map((section, index) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors py-1"
                  >
                    <span className="text-primary">{index + 1}.</span>
                    {section.title}
                  </a>
                ))}
              </nav>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Policy Sections */}
      <section className="py-8 container">
        <div className="max-w-3xl mx-auto space-y-8">
          {sections.map((section, index) => (
            <div
              key={section.id}
              id={section.id}
            >
              <Card className="border-border/50">
                <CardContent className="p-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="rounded-lg bg-primary/10 p-2 flex-shrink-0">
                      <section.icon className="h-5 w-5 text-primary" />
                    </div>
                    <h2 className="text-xl font-display font-bold text-foreground pt-1">
                      {section.title}
                    </h2>
                  </div>
                  <div className="prose prose-sm prose-invert max-w-none">
                    {section.content.split('\n\n').map((paragraph, pIndex) => (
                      <div key={pIndex} className="mb-4 last:mb-0">
                        {paragraph.startsWith('**') ? (
                          <div>
                            {paragraph.split('\n').map((line, lIndex) => {
                              if (line.startsWith('**') && line.endsWith('**')) {
                                return (
                                  <h3 key={lIndex} className="font-semibold text-foreground mt-4 mb-2 first:mt-0">
                                    {line.replace(/\*\*/g, '')}
                                  </h3>
                                );
                              } else if (line.startsWith('**')) {
                                const parts = line.split('**');
                                return (
                                  <h3 key={lIndex} className="font-semibold text-foreground mt-4 mb-2 first:mt-0">
                                    {parts[1]}
                                  </h3>
                                );
                              } else if (line.startsWith('•')) {
                                return (
                                  <p key={lIndex} className="text-muted-foreground pl-4 py-0.5">
                                    {line}
                                  </p>
                                );
                              }
                              return (
                                <p key={lIndex} className="text-muted-foreground">
                                  {line}
                                </p>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-muted-foreground whitespace-pre-line">
                            {paragraph}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      </section>

      {/* Footer CTA */}
      <section className="py-16 container">
        <div
          className="max-w-3xl mx-auto text-center"
        >
          <p className="text-muted-foreground mb-4">
            Have questions about our privacy practices?
          </p>
          <Link
            to="/contact"
            className="text-primary hover:underline font-medium"
          >
            Contact ZeroGraph →
          </Link>
        </div>
      </section>

      <div className="h-20" />
    </div>
  );
}
