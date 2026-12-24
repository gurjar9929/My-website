import { motion } from "framer-motion";
import { ArrowRight, Download, MessageCircle } from "lucide-react";
import { usePublicProfile } from "@/hooks/use-public-content";

function validHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function Hero() {
  const { data: profile } = usePublicProfile();

  const isAvailable = profile ? profile.availabilityStatus.isAvailable : true;
  const availabilityLabel = profile
    ? profile.availabilityStatus.label
    : "Accepting New Projects Worldwide";
  const subtitle =
    profile?.shortIntro.trim() ||
    "I'm Rahul Gurjar. I craft premium, award-winning digital experiences that elevate brands and captivate audiences.";
  const resumeHref = validHttpUrl(profile?.resumeUrl);
  const socialLinks = [
    { label: "Github", href: validHttpUrl(profile?.socialLinks.github) },
    { label: "Linkedin", href: validHttpUrl(profile?.socialLinks.linkedin) },
    { label: "Twitter", href: validHttpUrl(profile?.socialLinks.twitter) },
  ].filter((social): social is { label: string; href: string } =>
    Boolean(social.href),
  );
  return (
    <section 
      id="top" 
      className="min-h-[100dvh] flex pt-20 overflow-hidden relative text-right justify-center items-center"
    >
      {/* Background Orbs */}
      <div className="absolute top-0 left-0 w-[40vw] h-[40vw] bg-accent/10 blur-[100px] animate-float opacity-50 rounded-full mix-blend-screen pointer-events-none -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-[30vw] h-[30vw] bg-primary/10 blur-[100px] animate-float opacity-50 rounded-full mix-blend-screen pointer-events-none translate-x-1/4 translate-y-1/4" style={{ animationDelay: "-4s" }} />
      {/* Noise Texture */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />
      <div className="max-w-5xl mx-auto px-6 flex flex-col items-center text-center relative z-10 w-full ml-[0px] mr-[0px] pl-[20px] pr-[20px]">
        {/* Availability Badge */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="glass-card rounded-full px-4 py-2 text-sm font-medium mb-8 flex items-center gap-3 shadow-lg"
        >
          <span className="relative flex h-2 w-2">
            {isAvailable && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
            )}
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                isAvailable ? "bg-green-500" : "bg-muted-foreground"
              }`}
            ></span>
          </span>
          {availabilityLabel}
        </motion.div>

        {/* Hero Title */}
        <motion.h1
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="text-5xl md:text-7xl lg:text-8xl xl:text-9xl font-extrabold tracking-tighter leading-tight mb-6"
        >
          <span className="block text-foreground">Creative Website</span>
          <span className="block text-gradient">Designer</span>
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="text-lg md:text-xl lg:text-2xl text-muted-foreground font-light max-w-2xl mb-12"
        >
          {subtitle}
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto"
        >
          <a
            href="#contact"
            className="group flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-full h-14 px-8 font-medium shadow-lg shadow-[rgba(241,90,36,0.18)] w-full sm:w-auto hover:bg-[#C9471C] transition-colors"
            data-testid="link-hero-contact"
          >
            Start a Project
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </a>
          
          {resumeHref && (
            <a
              href={resumeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 glass-card border-border/50 hover:border-primary/60 hover:bg-muted rounded-full h-14 px-8 font-medium w-full sm:w-auto transition-all text-foreground"
              data-testid="link-hero-cv"
            >
              <Download className="w-5 h-5" />
              Download CV
            </a>
          )}
          
          <a
            href="https://wa.me/919929886660?text=Hi%20Rahul%2C%20I%20would%20like%20to%20discuss%20a%20project"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 bg-primary hover:bg-[#C9471C] text-white rounded-full h-14 px-8 font-medium w-full sm:w-auto transition-all shadow-lg shadow-[rgba(241,90,36,0.20)]"
            data-testid="link-hero-whatsapp"
          >
            <MessageCircle className="w-5 h-5" />
            WhatsApp
          </a>
        </motion.div>

        {/* Social Icons */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center gap-6 mt-12"
        >
          {socialLinks.map((social) => (
            <a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground transition-colors text-sm uppercase tracking-widest font-medium"
            >
              {social.label}
            </a>
          ))}
        </motion.div>
      </div>
    </section>
  );
}