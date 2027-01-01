import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { ThemeProvider } from '@/components/theme-provider';
import { CursorEffect } from '@/components/ui/cursor-effect';
import Home from '@/pages/home';
import AdminLoginPage from '@/pages/admin/login';
import AdminDashboardPage from '@/pages/admin/dashboard';
import AdminContentManagerPage from '@/pages/admin/content-manager';
import AdminInquiriesPage from '@/pages/admin/inquiries';
import AdminProfilePage from '@/pages/admin/profile';
import AdminArticlesPage from '@/pages/admin/articles';
import BlogPage from '@/pages/blog';
import BlogArticlePage from '@/pages/blog-article';
import { AdminAuthProvider } from '@/components/admin/admin-auth-provider';

const queryClient = new QueryClient();
declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
    gtag: (...args: unknown[]) => void;
  }
}

function GoogleAnalytics() {
  const [location] = useLocation();

  useEffect(() => {
    if (location.startsWith('/admin')) {
      return;
    }

    if (typeof window.gtag !== 'function') {
      return;
    }

    window.gtag('event', 'page_view', {
      page_path: location + window.location.search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [location]);

  return null;
}

function PublicHome() {
  return (
    <>
      <CursorEffect />
      <Home />
    </>
  );
}

function AdminProjectsPage() {
  return <AdminContentManagerPage type="projects" />;
}

function AdminServicesPage() {
  return <AdminContentManagerPage type="services" />;
}

function AdminSkillsPage() {
  return <AdminContentManagerPage type="skills" />;
}

function AdminTestimonialsPage() {
  return <AdminContentManagerPage type="testimonials" />;
}

function Router() {
  return (
    <Switch>
      <Route path="/admin/login" component={AdminLoginPage} />
      <Route path="/admin/dashboard" component={AdminDashboardPage} />
      <Route path="/admin/profile" component={AdminProfilePage} />
      <Route path="/admin/projects" component={AdminProjectsPage} />
      <Route path="/admin/services" component={AdminServicesPage} />
      <Route path="/admin/skills" component={AdminSkillsPage} />
      <Route path="/admin/testimonials" component={AdminTestimonialsPage} />
      <Route path="/admin/articles" component={AdminArticlesPage} />
      <Route path="/admin/inquiries" component={AdminInquiriesPage} />
      <Route path="/blog/:slug" component={BlogArticlePage} />
      <Route path="/blog" component={BlogPage} />
      <Route path="/" component={PublicHome} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="portfolio-theme">
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <GoogleAnalytics />
            <AdminAuthProvider>
              <Router />
            </AdminAuthProvider>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;