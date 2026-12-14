import { useEffect, useState, useRef } from "react";
import { motion, useInView } from "framer-motion";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Code2,
  Coffee,
  Star,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { usePublicProfile } from "@/hooks/use-public-content";
import type { PublicProfileStat } from "@/lib/public-content-api";

const STAT_ICON_MAP: Record<PublicProfileStat["icon"], LucideIcon> = {
  coffee: Coffee,
  check: CheckCircle2,
  users: Users,
  trophy: Trophy,
  award: Award,
  briefcase: Briefcase,
  code: Code2,
  star: Star,
};

const FALLBACK_STATS: PublicProfileStat[] = [
  { value: 5, label: "Years Exp", icon: "coffee" },
  { value: 40, label: "Projects", icon: "check" },
  { value: 25, label: "Clients", icon: "users" },
  { value: 12, label: "Awards", icon: "trophy" },
];

const FALLBACK_PARAGRAPHS = [
  "I am a passionate Website Designer and Frontend Developer based in Jaipur, India. With a deep appreciation for both aesthetics and engineering, I create digital experiences that don't just look beautiful, but perform flawlessly.",
  "My approach bridges the gap between creative vision and technical execution. Whether I'm crafting a luxury real estate portfolio or building a high-performance business dashboard, I obsess over every pixel, every animation, and every line of code.",
];

function StatCounter({ value, label, icon: Icon, delay = 0 }: { value: number; label: string; icon: any; delay?: number }) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-50px" });

  useEffect(() => {
    if (isInView) {
      setTimeout(() => {
        let current = 0;
        const duration = 2000;
        const interval = 16;
        const step = (value / duration) * interval;
        
        const timer = setInterval(() => {
          current += step;
          if (current >= value) {
            setCount(value);
            clearInterval(timer);
          } else {
            setCount(Math.floor(current));
          }
        }, interval);

        return () => clearInterval(timer);
      }, delay * 1000);
    }
  }, [isInView, value, delay]);

  return (
    <div ref={ref} className="glass-card p-6 rounded-2xl flex flex-col items-center justify-center text-center">
      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
        <Icon className="w-5 h-5" />
      </div>
      <div className="text-4xl font-bold tracking-tighter text-foreground mb-1 flex items-baseline">
        {count}
        <span className="text-primary ml-1 text-2xl">+</span>
      </div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
        {label}
      </div>
    </div>
  );
}

export function About() {
  const { data: profile } = usePublicProfile();

  const imageUrl = profile?.profileImageUrl ?? "/images/profile-rahul.png";
  const imageAlt = profile?.profileImageAlt ?? "Rahul Gurjar";
  const isAvailable = profile ? profile.availabilityStatus.isAvailable : true;
  const availabilityLabel = profile
    ? profile.availabilityStatus.label
    : "Open to work";
  const headingLine1 =
    profile?.aboutHeadingLine1.trim() || "Designing with purpose.";
  const headingLine2 =
    profile?.aboutHeadingLine2.trim() || "Building with precision.";
  const paragraphs = profile?.aboutDescription.trim()
    ? profile.aboutDescription
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : FALLBACK_PARAGRAPHS;
  const stats =
    profile && profile.stats.length > 0 ? profile.stats : FALLBACK_STATS;
  const expertise = profile?.expertise ?? [];

  return (
    <section id="about" className="py-24 lg:py-32 px-6 relative z-10">
      <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        
        {/* Left Col - Photo */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <div className="aspect-[4/5] rounded-[2.5rem] glass-card p-3 shadow-2xl relative max-w-md mx-auto lg:max-w-none">
            <div className="w-full h-full rounded-[2rem] bg-muted/30 overflow-hidden group relative">
              <img 
                src={imageUrl} 
                alt={imageAlt} 
                className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700 scale-105 group-hover:scale-100"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent pointer-events-none" />
              
              <div className="glass-card p-4 rounded-xl absolute bottom-6 left-6 right-6 flex items-center gap-3 border border-white/10 shadow-xl">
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
                <span className="text-sm font-medium text-foreground">
                  {availabilityLabel}
                </span>
              </div>
            </div>
            
            {/* Decorative elements */}
            <div className="absolute -top-6 -right-6 w-32 h-32 bg-primary/20 blur-[40px] rounded-full pointer-events-none -z-10" />
            <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-accent/20 blur-[50px] rounded-full pointer-events-none -z-10" />
          </div>
        </motion.div>

        {/* Right Col - Content */}
        <div className="lg:col-span-7 flex flex-col">
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          >
            <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">About Me</h3>
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tighter leading-[1.1] mb-8">
              <span className="block font-bold">{headingLine1}</span>
              <span className="block font-light text-muted-foreground">{headingLine2}</span>
            </h2>
            
            <div className="flex flex-col gap-6 text-lg font-light text-muted-foreground mb-8">
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            {expertise.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-10">
                {expertise.map((item) => (
                  <span
                    key={item}
                    className="glass-card px-3.5 py-1.5 rounded-full text-xs font-medium text-foreground/90"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </motion.div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {stats.map((stat, index) => (
              <StatCounter
                key={`${stat.label}-${index}`}
                value={stat.value}
                label={stat.label}
                icon={STAT_ICON_MAP[stat.icon] ?? CheckCircle2}
                delay={0.2 + index * 0.1}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}