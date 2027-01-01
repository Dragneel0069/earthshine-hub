import { useState, useEffect } from "react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useNavigate } from "react-router-dom";
import { Leaf, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { signupSchema } from "@/lib/validation";
import { SEO } from "@/components/shared/SEO";
import { PasswordStrengthIndicator } from "@/components/auth/PasswordStrengthIndicator";
import { useFormSecurity } from "@/hooks/useFormSecurity";
import { HoneypotField } from "@/components/shared/HoneypotField";
import { useRateLimiter } from "@/hooks/useRateLimiter";

const benefits = [
  "Record activities by facility",
  "Export emissions reports in PDF and CSV",
  "Review factor sources and units",
  "Explore reduction scenarios",
];

const Signup = () => {
  const [checkEmail,setCheckEmail]=useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [honeypot, setHoneypot] = useState("");

  const { signUp, signInWithGoogle, user, loading } = useAuth();
  const { validateSubmission } = useFormSecurity({ minSubmitTime: 3 });
  const { checkLimit, isLimited } = useRateLimiter({ key: 'signup', maxAttempts: 5, windowMs: 300000 });
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) {
      navigate("/dashboard");
    }
  }, [user, loading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = signupSchema.safeParse({ firstName, lastName, company, email, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach((err) => {
        if (err.path[0]) fieldErrors[err.path[0] as string] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    // Security checks
    const securityCheck = validateSubmission();
    if (!securityCheck.valid) {
      console.warn('Security validation failed:', securityCheck.reason);
      if(securityCheck.reason==="timing") setErrors({email:"Please wait a moment and submit again."});
      return;
    }

    // Rate limiting check
    if (!checkLimit()) {
      return;
    }

    // Honeypot check (bot trap)
    if (honeypot) {
      console.warn('Honeypot triggered');
      return;
    }

    setIsLoading(true);
    const { error,confirmEmail } = await signUp(result.data.email, password, {
      first_name: result.data.firstName,
      last_name: result.data.lastName,
      company: result.data.company,
    });
    setIsLoading(false);

    if(confirmEmail){setCheckEmail(true);return;}
    if (!error) {
      navigate("/dashboard");
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    const {error}=await signInWithGoogle();
    if(error)setIsGoogleLoading(false);
    // OAuth redirects, so no need to handle loading state after
  };

  if(checkEmail) return <main className="zg zg-center"><section className="zg-card zg-pad zg-stack"><h1>Check your inbox</h1>
    <p>If your email needs verification, open the link sent to {email} in this browser to finish signing up.</p><Link to="/login" className="zg-link">Back to sign in</Link></section></main>;
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="zg min-h-screen bg-background">
      <SEO 
        title="Sign Up"
        url="/signup"
        description="Create your ZeroGraph account to calculate emissions and prepare your company inventory."
      />
      <PublicHeader />
      <main className="container py-8 lg:py-14">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-24 items-center max-w-5xl mx-auto">
          {/* Left side - Benefits */}
          <div className="hidden lg:block">
            <p className="text-3xl font-bold font-display mb-4">
              Build your carbon inventory
            </p>
            <p className="text-muted-foreground text-lg mb-8">
              Explore a sample and save one estimate. Subscribe to bring your team’s activity data together in one company inventory.
            </p>
            <ul className="space-y-4">
              {benefits.map((benefit, index) => (
                <li key={index} className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                  <span className="text-foreground">{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right side - Form */}
          <Card className="w-full">
            <CardHeader className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary mb-4">
                <Leaf className="h-6 w-6 text-primary-foreground" />
              </div>
              <h1 className="text-2xl font-display font-semibold leading-none tracking-tight">Create an account</h1>
              <CardDescription>
                Verify your sign-in to save your free electricity estimate. Shared company workspaces require a subscription.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Google OAuth Button */}
              <Button
                type="button"
                variant="outline"
                className="w-full h-11 mb-4"
                onClick={handleGoogleSignIn}
                disabled={isGoogleLoading}
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <svg className="h-5 w-5 mr-2" viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="currentColor"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                Continue with Google
              </Button>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">
                    Or continue with email
                  </span>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First name</Label>
                    <Input
                      id="firstName"
                      placeholder="John"
                      className="h-11"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                    {errors.firstName && (
                      <p className="text-sm text-destructive">{errors.firstName}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last name</Label>
                    <Input
                      id="lastName"
                      placeholder="Doe"
                      className="h-11"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                    {errors.lastName && (
                      <p className="text-sm text-destructive">{errors.lastName}</p>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company">Company name</Label>
                  <Input
                    id="company"
                    placeholder="Acme Inc."
                    className="h-11"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                  {errors.company && (
                    <p className="text-sm text-destructive">{errors.company}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Work email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="john@company.com"
                    className="h-11"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {errors.email && (
                    <p className="text-sm text-destructive">{errors.email}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="At least 12 characters"
                    className="h-11"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                  <PasswordStrengthIndicator password={password} />
                  {errors.password && (
                    <p className="text-sm text-destructive">{errors.password}</p>
                  )}
                </div>

                {/* Honeypot field - hidden from users, traps bots */}
                <HoneypotField value={honeypot} onChange={setHoneypot} name="_website" />

                <Button type="submit" className="w-full h-11" disabled={isLoading || isLimited}>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Create account
                </Button>
                <p className="text-xs text-center text-muted-foreground">
                  By signing up, you agree to our{" "}
                  <Link to="/terms" className="underline hover:text-foreground">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link to="/privacy" className="underline hover:text-foreground">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </form>
              <div className="mt-6 text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link to="/login" className="text-primary font-medium hover:underline">
                  Sign in
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default Signup;
