import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Mail, Phone, MapPin, Loader2, CheckCircle, AlertCircle, MessageCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { submitContactForm } from "@/lib/contact-api";

const formSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Invalid email address").max(255),
  phone: z.string().trim().min(7, "Phone must be at least 7 characters").max(40),
  company: z.string().trim().max(180).optional(),
  service: z.string().trim().min(1, "Please select a service").max(180),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(10_000),
  honeypot: z.string().max(0)
});

type FormValues = z.infer<typeof formSchema>;

export function Contact() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const submissionInProgress = useRef(false);
  
  const { register, handleSubmit, formState: { errors }, reset } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { honeypot: "" }
  });

  const onSubmit = async (data: FormValues) => {
    if (data.honeypot || submissionInProgress.current) return;
    
    submissionInProgress.current = true;
    setFeedbackMessage("");
    setStatus("loading");
    
    try {
      await submitContactForm(data, import.meta.env.VITE_API_URL ?? "");

      setStatus("success");
      reset();
      setTimeout(() => setStatus("idle"), 6000);
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : "Unable to send your message. Please try again.",
      );
      setStatus("error");
      setTimeout(() => setStatus("idle"), 5000);
    } finally {
      submissionInProgress.current = false;
    }
  };

  return (
    <section id="contact" className="py-24 lg:py-32 px-6 relative z-10 overflow-hidden">
      <div className="max-w-7xl mx-auto grid min-w-0 lg:grid-cols-2 gap-16 lg:gap-24">
        
        {/* Left Col */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="min-w-0"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Contact</h3>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tighter mb-8 leading-tight">
            Let's build something <span className="text-gradient block">extraordinary.</span>
          </h2>
          
          <p className="text-lg font-light text-muted-foreground mb-12 max-w-md">
            Have a project in mind? Looking to partner with a reliable developer? I'm currently available for new projects and collaborations worldwide.
          </p>

          <div className="flex flex-col gap-8 mb-12">
            <a href="mailto:gurjarrahul2345@gmail.com" className="flex items-center gap-6 group w-full max-w-full" data-testid="link-contact-email">
              <div className="w-16 h-16 rounded-[1.25rem] bg-card border border-border group-hover:bg-primary group-hover:border-primary transition-all flex items-center justify-center shadow-sm flex-shrink-0">
                <Mail className="w-6 h-6 text-foreground group-hover:text-primary-foreground transition-colors" />
              </div>
              <div className="min-w-0">
                <div className="text-sm text-muted-foreground mb-1">Email Me</div>
                <div className="text-lg md:text-xl font-medium group-hover:text-primary transition-colors break-all">gurjarrahul2345@gmail.com</div>
              </div>
            </a>

            <a href="tel:+919929886660" className="flex items-center gap-6 group w-fit" data-testid="link-contact-phone">
              <div className="w-16 h-16 rounded-[1.25rem] bg-card border border-border group-hover:bg-primary group-hover:border-primary transition-all flex items-center justify-center shadow-sm">
                <Phone className="w-6 h-6 text-foreground group-hover:text-primary-foreground transition-colors" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">Call Me</div>
                <div className="text-xl font-medium group-hover:text-primary transition-colors">+91 99298 86660</div>
              </div>
            </a>

            <div className="flex items-center gap-6">
              <div className="w-16 h-16 rounded-[1.25rem] bg-card border border-border flex items-center justify-center shadow-sm">
                <MapPin className="w-6 h-6 text-foreground" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground mb-1">Location</div>
                <div className="text-xl font-medium">Jaipur, India <span className="text-muted-foreground font-light text-base">/ Available Worldwide</span></div>
              </div>
            </div>
          </div>

          {/* Map placeholder */}
          <div className="w-full h-48 rounded-3xl border border-border/50 flex flex-col items-center justify-center bg-muted/20 relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('https://api.mapbox.com/styles/v1/mapbox/dark-v10/static/75.8189,26.9124,11/800x400?access_token=pk.eyJ1IjoiZXhhbXBsZSIsImEiOiJja3BvcTdueWowMWFzMnVwYjNvc2x2d3IzIn0.example')] bg-cover bg-center opacity-30 grayscale saturate-0 pointer-events-none" />
            <MapPin className="w-8 h-8 text-primary mb-2 relative z-10" />
            <div className="bg-background/80 backdrop-blur px-4 py-1.5 rounded-full text-sm font-medium border border-white/10 shadow-sm relative z-10">
              Jaipur, India
            </div>
          </div>
        </motion.div>

        {/* Right Col - Form */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="min-w-0"
        >
          <div className="glass-card p-8 md:p-12 rounded-[2.5rem] shadow-2xl relative">
            <h3 className="text-3xl font-bold mb-8">Project Inquiry</h3>
            
            {status === "success" && (
              <div className="absolute inset-0 z-50 bg-background/95 backdrop-blur-sm rounded-[2.5rem] flex flex-col items-center justify-center text-center p-8 animate-in fade-in zoom-in duration-300">
                <div className="w-20 h-20 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mb-6">
                  <CheckCircle className="w-10 h-10" />
                </div>
                <h4 className="text-3xl font-bold mb-2">Message Sent!</h4>
                <p className="text-muted-foreground">Thank you for reaching out. I'll get back to you within 24-48 hours.</p>
              </div>
            )}
            
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
              {/* Honeypot */}
              <input type="text" {...register("honeypot")} className="absolute left-[-9999px]" aria-hidden="true" tabIndex={-1} />

              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <input 
                    type="text" 
                    placeholder="Full Name *" 
                    {...register("fullName")}
                    className={`w-full h-14 rounded-xl px-5 bg-background/40 border transition-colors outline-none focus:ring-2 focus:ring-primary/20 ${errors.fullName ? "border-destructive" : "border-border/50 focus:border-primary"}`}
                    data-testid="input-contact-name"
                  />
                  {errors.fullName && <span className="text-xs text-destructive mt-1 ml-2">{errors.fullName.message}</span>}
                </div>
                
                <div>
                  <input 
                    type="email" 
                    placeholder="Email Address *" 
                    {...register("email")}
                    className={`w-full h-14 rounded-xl px-5 bg-background/40 border transition-colors outline-none focus:ring-2 focus:ring-primary/20 ${errors.email ? "border-destructive" : "border-border/50 focus:border-primary"}`}
                    data-testid="input-contact-email"
                  />
                  {errors.email && <span className="text-xs text-destructive mt-1 ml-2">{errors.email.message}</span>}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <input 
                    type="tel" 
                    placeholder="Phone Number *" 
                    {...register("phone")}
                    className={`w-full h-14 rounded-xl px-5 bg-background/40 border transition-colors outline-none focus:ring-2 focus:ring-primary/20 ${errors.phone ? "border-destructive" : "border-border/50 focus:border-primary"}`}
                    data-testid="input-contact-phone"
                  />
                  {errors.phone && <span className="text-xs text-destructive mt-1 ml-2">{errors.phone.message}</span>}
                </div>
                
                <div>
                  <input 
                    type="text" 
                    placeholder="Company (Optional)" 
                    {...register("company")}
                    className="w-full h-14 rounded-xl px-5 bg-background/40 border border-border/50 focus:border-primary transition-colors outline-none focus:ring-2 focus:ring-primary/20"
                    data-testid="input-contact-company"
                  />
                </div>
              </div>

              <div>
                <select 
                  {...register("service")}
                  className={`w-full h-14 rounded-xl px-5 bg-background/40 border transition-colors outline-none focus:ring-2 focus:ring-primary/20 appearance-none text-foreground ${errors.service ? "border-destructive" : "border-border/50 focus:border-primary"}`}
                  data-testid="select-contact-service"
                >
                  <option value="" disabled className="text-muted-foreground bg-background">Select Service Required *</option>
                  <option value="Business Website Design" className="bg-background">Business Website Design</option>
                  <option value="Landing Page Design" className="bg-background">Landing Page Design</option>
                  <option value="Portfolio Website" className="bg-background">Portfolio Website</option>
                  <option value="Real Estate Website" className="bg-background">Real Estate Website</option>
                  <option value="Restaurant Website" className="bg-background">Restaurant Website</option>
                  <option value="School & Education Website" className="bg-background">School & Education Website</option>
                  <option value="WordPress Website Design" className="bg-background">WordPress Website Design</option>
                  <option value="Website Redesign" className="bg-background">Website Redesign</option>
                  <option value="Frontend Development" className="bg-background">Frontend Development</option>
                  <option value="UI/UX Design" className="bg-background">UI/UX Design</option>
                  <option value="Other" className="bg-background">Other</option>
                </select>
                {errors.service && <span className="text-xs text-destructive mt-1 ml-2">{errors.service.message}</span>}
              </div>

              <div>
                <textarea 
                  placeholder="Project Details *" 
                  {...register("message")}
                  className={`w-full min-h-[150px] rounded-xl p-5 bg-background/40 border transition-colors outline-none focus:ring-2 focus:ring-primary/20 resize-y ${errors.message ? "border-destructive" : "border-border/50 focus:border-primary"}`}
                  data-testid="textarea-contact-message"
                />
                {errors.message && <span className="text-xs text-destructive mt-1 ml-2">{errors.message.message}</span>}
              </div>

              {status === "error" && (
                <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl flex items-start gap-3 text-destructive">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <strong>{feedbackMessage || "Failed to send message."}</strong> Please try again or email me directly at <a href="mailto:gurjarrahul2345@gmail.com" className="underline font-bold">gurjarrahul234@gmail.com</a>.
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-4 mt-2">
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="h-14 px-8 bg-primary text-primary-foreground rounded-xl font-medium min-w-[200px] flex items-center justify-center hover:bg-[#C9471C] transition-colors shadow-lg shadow-[rgba(241,90,36,0.12)] disabled:opacity-70 disabled:cursor-not-allowed"
                  data-testid="button-submit-contact"
                >
                  {status === "loading" ? (
                    <span className="flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Sending...</span>
                  ) : (
                    "Send Message"
                  )}
                </button>
                
                <a
                  href="https://wa.me/919929886660?text=Hi%20Rahul%2C%20I%20have%20an%20inquiry%20from%20your%20website"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-14 sm:w-14 px-8 sm:px-0 rounded-xl sm:rounded-full bg-primary text-white flex items-center justify-center hover:bg-[#C9471C] transition-colors shadow-lg shadow-[rgba(241,90,36,0.20)] gap-2 sm:gap-0"
                  aria-label="Chat on WhatsApp"
                  data-testid="link-contact-whatsapp-submit"
                >
                  <MessageCircle className="w-6 h-6" />
                  <span className="sm:hidden font-medium">WhatsApp Me Instead</span>
                </a>
              </div>
            </form>
          </div>
        </motion.div>

      </div>
    </section>
  );
}