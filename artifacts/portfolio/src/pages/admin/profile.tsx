import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Globe,
  ImagePlus,
  LoaderCircle,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { AdminLayout } from "@/components/admin/admin-layout";
import { AdminRouteGuard } from "@/components/admin/admin-route-guard";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import { uploadAdminImage } from "@/lib/admin-content-api";
import {
  fetchAdminProfile,
  profileStatIconValues,
  saveAdminProfile,
  validateAdminProfileForm,
  type AdminProfileInput,
  type AdminProfileRecord,
  type ProfileStatIcon,
} from "@/lib/admin-profile-api";

const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";

type ProfileFormState = {
  name: string;
  professionalTitle: string;
  profileImageMediaId: string | null;
  shortIntro: string;
  aboutHeadingLine1: string;
  aboutHeadingLine2: string;
  aboutDescription: string;
  experienceYears: string;
  stats: Array<{ label: string; value: string; icon: ProfileStatIcon }>;
  expertiseText: string;
  resumeUrl: string;
  socialGithub: string;
  socialLinkedin: string;
  socialTwitter: string;
  socialWebsite: string;
  socialInstagram: string;
  isAvailable: boolean;
  availabilityLabel: string;
  isPublished: boolean;
};

const EMPTY_FORM: ProfileFormState = {
  name: "",
  professionalTitle: "",
  profileImageMediaId: null,
  shortIntro: "",
  aboutHeadingLine1: "",
  aboutHeadingLine2: "",
  aboutDescription: "",
  experienceYears: "0",
  stats: [],
  expertiseText: "",
  resumeUrl: "",
  socialGithub: "",
  socialLinkedin: "",
  socialTwitter: "",
  socialWebsite: "",
  socialInstagram: "",
  isAvailable: true,
  availabilityLabel: "Open to work",
  isPublished: false,
};

function formFromRecord(record: AdminProfileRecord | null): ProfileFormState {
  if (!record) return { ...EMPTY_FORM, stats: [] };
  return {
    name: record.name,
    professionalTitle: record.professionalTitle,
    profileImageMediaId: record.profileImageMediaId,
    shortIntro: record.shortIntro,
    aboutHeadingLine1: record.aboutHeadingLine1,
    aboutHeadingLine2: record.aboutHeadingLine2,
    aboutDescription: record.aboutDescription,
    experienceYears: String(record.experienceYears),
    stats: record.stats.map((stat) => ({
      label: stat.label,
      value: String(stat.value),
      icon: stat.icon,
    })),
    expertiseText: record.expertise.join("\n"),
    resumeUrl: record.resumeUrl ?? "",
    socialGithub: record.socialLinks.github ?? "",
    socialLinkedin: record.socialLinks.linkedin ?? "",
    socialTwitter: record.socialLinks.twitter ?? "",
    socialWebsite: record.socialLinks.website ?? "",
    socialInstagram: record.socialLinks.instagram ?? "",
    isAvailable: record.availabilityStatus.isAvailable,
    availabilityLabel: record.availabilityStatus.label,
    isPublished: record.isPublished,
  };
}

function toPayload(form: ProfileFormState): AdminProfileInput {
  const expertise = form.expertiseText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    name: form.name.trim(),
    professionalTitle: form.professionalTitle.trim(),
    profileImageMediaId: form.profileImageMediaId,
    shortIntro: form.shortIntro.trim(),
    aboutHeadingLine1: form.aboutHeadingLine1.trim(),
    aboutHeadingLine2: form.aboutHeadingLine2.trim(),
    aboutDescription: form.aboutDescription.trim(),
    experienceYears: Number.parseInt(form.experienceYears, 10),
    stats: form.stats.map((stat) => ({
      label: stat.label.trim(),
      value: Number.parseInt(stat.value, 10),
      icon: stat.icon,
    })),
    expertise,
    resumeUrl: form.resumeUrl.trim() || null,
    socialLinks: {
      github: form.socialGithub.trim() || null,
      linkedin: form.socialLinkedin.trim() || null,
      twitter: form.socialTwitter.trim() || null,
      website: form.socialWebsite.trim() || null,
      instagram: form.socialInstagram.trim() || null,
    },
    availabilityStatus: {
      isAvailable: form.isAvailable,
      label: form.availabilityLabel.trim(),
    },
    isPublished: form.isPublished,
  };
}

function validImageFile(file: File): boolean {
  return (
    ["image/png", "image/jpeg", "image/webp"].includes(file.type) &&
    file.size > 0 &&
    file.size <= 5 * 1024 * 1024
  );
}

function resolveMediaPreviewUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("blob:") || url.startsWith("http") || !apiBaseUrl) {
    return url;
  }
  return `${apiBaseUrl.replace(/\/+$/, "")}${url}`;
}

function AdminProfileContent() {
  const { state } = useAdminAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [savedRecord, setSavedRecord] = useState<AdminProfileRecord | null>(
    null,
  );
  const [initialFormSnapshot, setInitialFormSnapshot] =
    useState<ProfileFormState>(EMPTY_FORM);
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const record = await fetchAdminProfile(apiBaseUrl);
      const nextForm = formFromRecord(record);
      setSavedRecord(record);
      setInitialFormSnapshot(nextForm);
      setForm(nextForm);
      setImageFile(null);
      setImagePreview(record?.profileImage?.url ?? "");
      setFieldErrors({});
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load profile settings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (state.status === "authenticated") {
      void loadProfile();
    }
  }, [loadProfile, state.status]);

  const isDirty = useMemo(() => {
    if (imageFile !== null) return true;
    return JSON.stringify(form) !== JSON.stringify(initialFormSnapshot);
  }, [form, imageFile, initialFormSnapshot]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  if (state.status !== "authenticated") {
    return null;
  }

  function updateField<K extends keyof ProfileFormState>(
    key: K,
    value: ProfileFormState[K],
  ) {
    setSaveSuccess("");
    setSaveError("");
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!validImageFile(file)) {
      setSaveError("Choose a PNG, JPEG or WebP image up to 5 MB.");
      event.currentTarget.value = "";
      return;
    }
    setSaveError("");
    setSaveSuccess("");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    event.currentTarget.value = "";
  }

  function handleRemoveImage() {
    setImageFile(null);
    setImagePreview("");
    updateField("profileImageMediaId", null);
  }

  function addStat() {
    if (form.stats.length >= 6) return;
    updateField("stats", [
      ...form.stats,
      { label: "", value: "0", icon: "check" },
    ]);
  }

  function updateStat(
    index: number,
    patch: Partial<{ label: string; value: string; icon: ProfileStatIcon }>,
  ) {
    updateField(
      "stats",
      form.stats.map((item, idx) =>
        idx === index ? { ...item, ...patch } : item,
      ),
    );
  }

  function removeStat(index: number) {
    updateField(
      "stats",
      form.stats.filter((_, idx) => idx !== index),
    );
  }

  function handleReset() {
    if (
      isDirty &&
      !window.confirm(
        "Discard all unsaved profile changes and restore the last saved version?",
      )
    ) {
      return;
    }
    setForm(initialFormSnapshot);
    setImageFile(null);
    setImagePreview(savedRecord?.profileImage?.url ?? "");
    setFieldErrors({});
    setSaveError("");
    setSaveSuccess("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError("");
    setSaveSuccess("");

    const payload = toPayload(form);
    const errors = validateAdminProfileForm(payload);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSaveError("Please fix the highlighted profile fields before saving.");
      return;
    }
    setFieldErrors({});
    setSaving(true);

    try {
      if (imageFile) {
        const uploaded = await uploadAdminImage(
          imageFile,
          payload.name || "Profile photo",
          apiBaseUrl,
        );
        payload.profileImageMediaId = uploaded.id;
      }

      const saved = await saveAdminProfile(payload, apiBaseUrl);
      const nextForm = formFromRecord(saved);
      setSavedRecord(saved);
      setInitialFormSnapshot(nextForm);
      setForm(nextForm);
      setImageFile(null);
      setImagePreview(saved.profileImage?.url ?? "");
      setSaveSuccess("Profile & About content saved successfully.");
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Unable to save profile settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  const previewUrl = resolveMediaPreviewUrl(imagePreview);

  return (
    <AdminLayout user={state.user}>
      <div className="admin-dashboard__heading">
        <div className="admin-dashboard__intro">
          <p className="admin-dashboard__eyebrow">Portfolio CMS</p>
          <h1 className="admin-dashboard__title">Profile &amp; About</h1>
          <p className="admin-dashboard__description">
            Manage your public identity, About section narrative, statistics,
            expertise, resume link, and social profiles.
          </p>
        </div>
        <div className="admin-profile-header-actions">
          {isDirty && (
            <span className="admin-profile-dirty-badge" role="status">
              Unsaved changes
            </span>
          )}
          <span className="admin-dashboard__badge admin-profile-status-badge">
            {form.isPublished ? "Published" : "Draft / Fallback active"}
          </span>
        </div>
      </div>

      {loadError && (
        <div className="admin-alert admin-alert--error" role="alert">
          <p className="admin-alert__message">{loadError}</p>
          <button
            className="admin-alert__action"
            onClick={() => void loadProfile()}
            type="button"
          >
            Retry loading profile
          </button>
        </div>
      )}

      {!loading && !loadError && !savedRecord && (
        <div className="admin-alert admin-alert--warning" role="status">
          <p className="admin-alert__message">
            No custom profile has been saved in the database yet. The public
            website is currently displaying its built-in fallback content until
            you save and publish a profile.
          </p>
        </div>
      )}

      {saveError && (
        <div className="admin-alert admin-alert--error" role="alert">
          <p className="admin-alert__message">{saveError}</p>
        </div>
      )}

      {saveSuccess && (
        <div className="admin-alert admin-alert--success" role="status">
          <p className="admin-alert__message">{saveSuccess}</p>
        </div>
      )}

      {loading ? (
        <div className="admin-panel admin-content-state">
          <LoaderCircle className="admin-content-spinner" aria-hidden="true" />
          <p>Loading profile settings…</p>
        </div>
      ) : (
        <form
          className="admin-profile-form"
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
        >
          {/* Section 1: Identity & Profile Image */}
          <section
            aria-labelledby="profile-identity-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <UserRound aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2 className="admin-panel__title" id="profile-identity-heading">
                  Identity &amp; Profile Image
                </h2>
                <p className="admin-panel__subtitle">
                  Your name, professional role, portrait photo, and availability.
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <div className="admin-profile-two-col">
                <div className="admin-content-field">
                  <label className="admin-field__label" htmlFor="profile-name">
                    Full name
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.name)}
                    id="profile-name"
                    onChange={(event) =>
                      updateField("name", event.currentTarget.value)
                    }
                    placeholder="Your full name"
                    required
                    type="text"
                    value={form.name}
                  />
                  {fieldErrors.name && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-title"
                  >
                    Professional title
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.professionalTitle)}
                    id="profile-title"
                    onChange={(event) =>
                      updateField(
                        "professionalTitle",
                        event.currentTarget.value,
                      )
                    }
                    placeholder="e.g. Creative Website Designer"
                    required
                    type="text"
                    value={form.professionalTitle}
                  />
                  {fieldErrors.professionalTitle && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.professionalTitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="admin-profile-image-box">
                {previewUrl ? (
                  <img
                    alt={form.name || "Profile preview"}
                    className="admin-profile-image-preview"
                    src={previewUrl}
                  />
                ) : (
                  <div className="admin-profile-image-placeholder">
                    <ImagePlus aria-hidden="true" />
                  </div>
                )}
                <div className="admin-profile-image-controls">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-image-upload"
                  >
                    Profile image
                  </label>
                  <div className="admin-content-upload-row">
                    <input
                      accept="image/png,image/jpeg,image/webp"
                      id="profile-image-upload"
                      onChange={handleImageChange}
                      type="file"
                    />
                    {previewUrl && (
                      <button
                        className="admin-button admin-button--secondary"
                        onClick={handleRemoveImage}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" />
                        Remove photo
                      </button>
                    )}
                  </div>
                  <p className="admin-profile-help">
                    Upload a PNG, JPEG, or WebP portrait (max 5 MB). Recommended
                    aspect ratio 4:5.
                  </p>
                </div>
              </div>

              <div className="admin-profile-availability-row">
                <label className="admin-content-checkbox">
                  <input
                    checked={form.isAvailable}
                    onChange={(event) =>
                      updateField("isAvailable", event.currentTarget.checked)
                    }
                    type="checkbox"
                  />
                  Currently available for new work / projects
                </label>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-availability-label"
                  >
                    Availability status label
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.availabilityLabel)}
                    id="profile-availability-label"
                    onChange={(event) =>
                      updateField(
                        "availabilityLabel",
                        event.currentTarget.value,
                      )
                    }
                    placeholder="Open to work"
                    required
                    type="text"
                    value={form.availabilityLabel}
                  />
                  {fieldErrors.availabilityLabel && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.availabilityLabel}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Introduction & About Description */}
          <section
            aria-labelledby="profile-about-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <Sparkles aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2 className="admin-panel__title" id="profile-about-heading">
                  Introduction &amp; About Copy
                </h2>
                <p className="admin-panel__subtitle">
                  Short introduction, section headline, and detailed About
                  biography.
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <div className="admin-content-field">
                <label
                  className="admin-field__label"
                  htmlFor="profile-short-intro"
                >
                  Short introduction
                </label>
                <textarea
                  aria-invalid={Boolean(fieldErrors.shortIntro)}
                  id="profile-short-intro"
                  onChange={(event) =>
                    updateField("shortIntro", event.currentTarget.value)
                  }
                  placeholder="Brief 1-2 sentence introduction..."
                  required
                  rows={2}
                  value={form.shortIntro}
                />
                {fieldErrors.shortIntro && (
                  <p className="admin-profile-field-error">
                    {fieldErrors.shortIntro}
                  </p>
                )}
              </div>

              <div className="admin-profile-two-col">
                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-heading-1"
                  >
                    About headline line 1
                  </label>
                  <input
                    id="profile-heading-1"
                    onChange={(event) =>
                      updateField(
                        "aboutHeadingLine1",
                        event.currentTarget.value,
                      )
                    }
                    placeholder="e.g. Designing with purpose."
                    type="text"
                    value={form.aboutHeadingLine1}
                  />
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-heading-2"
                  >
                    About headline line 2
                  </label>
                  <input
                    id="profile-heading-2"
                    onChange={(event) =>
                      updateField(
                        "aboutHeadingLine2",
                        event.currentTarget.value,
                      )
                    }
                    placeholder="e.g. Building with precision."
                    type="text"
                    value={form.aboutHeadingLine2}
                  />
                </div>
              </div>

              <div className="admin-content-field">
                <label
                  className="admin-field__label"
                  htmlFor="profile-about-description"
                >
                  Detailed About description
                </label>
                <textarea
                  aria-invalid={Boolean(fieldErrors.aboutDescription)}
                  id="profile-about-description"
                  onChange={(event) =>
                    updateField("aboutDescription", event.currentTarget.value)
                  }
                  placeholder="Write your detailed story. Separate paragraphs with a blank line."
                  required
                  rows={6}
                  value={form.aboutDescription}
                />
                {fieldErrors.aboutDescription && (
                  <p className="admin-profile-field-error">
                    {fieldErrors.aboutDescription}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Section 3: Experience & Statistics */}
          <section
            aria-labelledby="profile-stats-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <Award aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2 className="admin-panel__title" id="profile-stats-heading">
                  Experience &amp; Statistics
                </h2>
                <p className="admin-panel__subtitle">
                  Years of experience and up to 6 key metrics displayed in the
                  About section.
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <div className="admin-profile-two-col">
                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-experience-years"
                  >
                    Years of experience
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.experienceYears)}
                    className="admin-profile-experience-years"
                    id="profile-experience-years"
                    min={0}
                    max={80}
                    onChange={(event) =>
                      updateField("experienceYears", event.currentTarget.value)
                    }
                    type="number"
                    value={form.experienceYears}
                  />
                  {fieldErrors.experienceYears && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.experienceYears}
                    </p>
                  )}
                </div>
              </div>

              <div className="admin-profile-stats-list">
                {form.stats.map((stat, index) => (
                  <div className="admin-profile-stat-row" key={index}>
                    <div className="admin-content-field">
                      <label
                        className="admin-field__label"
                        htmlFor={`stat-label-${index}`}
                      >
                        Stat label
                      </label>
                      <input
                        aria-invalid={Boolean(
                          fieldErrors[`stat-${index}-label`],
                        )}
                        id={`stat-label-${index}`}
                        onChange={(event) =>
                          updateStat(index, {
                            label: event.currentTarget.value,
                          })
                        }
                        placeholder="e.g. Projects"
                        type="text"
                        value={stat.label}
                      />
                      {fieldErrors[`stat-${index}-label`] && (
                        <p className="admin-profile-field-error">
                          {fieldErrors[`stat-${index}-label`]}
                        </p>
                      )}
                    </div>

                    <div className="admin-content-field">
                      <label
                        className="admin-field__label"
                        htmlFor={`stat-value-${index}`}
                      >
                        Value
                      </label>
                      <input
                        aria-invalid={Boolean(
                          fieldErrors[`stat-${index}-value`],
                        )}
                        id={`stat-value-${index}`}
                        min={0}
                        onChange={(event) =>
                          updateStat(index, {
                            value: event.currentTarget.value,
                          })
                        }
                        type="number"
                        value={stat.value}
                      />
                      {fieldErrors[`stat-${index}-value`] && (
                        <p className="admin-profile-field-error">
                          {fieldErrors[`stat-${index}-value`]}
                        </p>
                      )}
                    </div>

                    <div className="admin-content-field">
                      <label
                        className="admin-field__label"
                        htmlFor={`stat-icon-${index}`}
                      >
                        Icon
                      </label>
                      <select
                        id={`stat-icon-${index}`}
                        onChange={(event) =>
                          updateStat(index, {
                            icon: event.currentTarget.value as ProfileStatIcon,
                          })
                        }
                        value={stat.icon}
                      >
                        {profileStatIconValues.map((iconName) => (
                          <option key={iconName} value={iconName}>
                            {iconName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      aria-label={`Remove stat ${index + 1}`}
                      className="admin-button admin-button--danger"
                      onClick={() => removeStat(index)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {form.stats.length < 6 && (
                <div>
                  <button
                    className="admin-button admin-button--secondary"
                    onClick={addStat}
                    type="button"
                  >
                    <Plus aria-hidden="true" />
                    Add statistic
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Section 4: Skills & Expertise */}
          <section
            aria-labelledby="profile-expertise-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <Briefcase aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2
                  className="admin-panel__title"
                  id="profile-expertise-heading"
                >
                  Skills &amp; Expertise
                </h2>
                <p className="admin-panel__subtitle">
                  Core areas of expertise highlighted alongside your bio (one
                  per line, up to 24).
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <div className="admin-content-field">
                <label
                  className="admin-field__label"
                  htmlFor="profile-expertise"
                >
                  Expertise areas (one per line)
                </label>
                <textarea
                  id="profile-expertise"
                  onChange={(event) =>
                    updateField("expertiseText", event.currentTarget.value)
                  }
                  placeholder={"UI/UX Design\nFrontend Architecture\nDesign Systems"}
                  rows={4}
                  value={form.expertiseText}
                />
              </div>
            </div>
          </section>

          {/* Section 5: Resume & Social Links */}
          <section
            aria-labelledby="profile-links-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <Globe aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2 className="admin-panel__title" id="profile-links-heading">
                  Resume &amp; Social Media URLs
                </h2>
                <p className="admin-panel__subtitle">
                  External HTTP/HTTPS links for your CV and social profiles.
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <div className="admin-profile-two-col">
                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-resume-url"
                  >
                    Resume / CV URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.resumeUrl)}
                    id="profile-resume-url"
                    onChange={(event) =>
                      updateField("resumeUrl", event.currentTarget.value)
                    }
                    placeholder="https://example.com/resume.pdf"
                    type="url"
                    value={form.resumeUrl}
                  />
                  {fieldErrors.resumeUrl && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.resumeUrl}
                    </p>
                  )}
                </div>
              </div>

              <div className="admin-profile-two-col">
                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-social-github"
                  >
                    GitHub URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.socialGithub)}
                    id="profile-social-github"
                    onChange={(event) =>
                      updateField("socialGithub", event.currentTarget.value)
                    }
                    placeholder="https://github.com/username"
                    type="url"
                    value={form.socialGithub}
                  />
                  {fieldErrors.socialGithub && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.socialGithub}
                    </p>
                  )}
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-social-linkedin"
                  >
                    LinkedIn URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.socialLinkedin)}
                    id="profile-social-linkedin"
                    onChange={(event) =>
                      updateField("socialLinkedin", event.currentTarget.value)
                    }
                    placeholder="https://linkedin.com/in/username"
                    type="url"
                    value={form.socialLinkedin}
                  />
                  {fieldErrors.socialLinkedin && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.socialLinkedin}
                    </p>
                  )}
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-social-twitter"
                  >
                    Twitter / X URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.socialTwitter)}
                    id="profile-social-twitter"
                    onChange={(event) =>
                      updateField("socialTwitter", event.currentTarget.value)
                    }
                    placeholder="https://x.com/username"
                    type="url"
                    value={form.socialTwitter}
                  />
                  {fieldErrors.socialTwitter && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.socialTwitter}
                    </p>
                  )}
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-social-website"
                  >
                    Personal website URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.socialWebsite)}
                    id="profile-social-website"
                    onChange={(event) =>
                      updateField("socialWebsite", event.currentTarget.value)
                    }
                    placeholder="https://example.com"
                    type="url"
                    value={form.socialWebsite}
                  />
                  {fieldErrors.socialWebsite && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.socialWebsite}
                    </p>
                  )}
                </div>

                <div className="admin-content-field">
                  <label
                    className="admin-field__label"
                    htmlFor="profile-social-instagram"
                  >
                    Instagram URL
                  </label>
                  <input
                    aria-invalid={Boolean(fieldErrors.socialInstagram)}
                    id="profile-social-instagram"
                    onChange={(event) =>
                      updateField("socialInstagram", event.currentTarget.value)
                    }
                    placeholder="https://instagram.com/username"
                    type="url"
                    value={form.socialInstagram}
                  />
                  {fieldErrors.socialInstagram && (
                    <p className="admin-profile-field-error">
                      {fieldErrors.socialInstagram}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section 6: Publishing & Save Bar */}
          <section
            aria-labelledby="profile-publish-heading"
            className="admin-panel"
          >
            <div className="admin-panel__heading">
              <div className="admin-panel__icon">
                <CheckCircle2 aria-hidden="true" />
              </div>
              <div className="admin-panel__heading-copy">
                <h2 className="admin-panel__title" id="profile-publish-heading">
                  Visibility &amp; Publishing
                </h2>
                <p className="admin-panel__subtitle">
                  Control whether this profile is live on the public website.
                  Unpublished profiles are never exposed publicly.
                </p>
              </div>
            </div>

            <div className="admin-profile-section-grid">
              <label className="admin-content-checkbox">
                <input
                  checked={form.isPublished}
                  onChange={(event) =>
                    updateField("isPublished", event.currentTarget.checked)
                  }
                  type="checkbox"
                />
                Publish Profile &amp; About content to the public website
              </label>
            </div>
          </section>

          <div className="admin-profile-footer-bar">
            <p className="admin-profile-help admin-profile-footer-bar__status">
              {isDirty
                ? "You have unsaved changes."
                : savedRecord
                  ? `Last updated ${new Date(savedRecord.updatedAt).toLocaleString()}`
                  : "Not saved yet."}
            </p>
            <div className="admin-profile-footer-bar__actions">
              <button
                className="admin-button admin-button--secondary"
                disabled={!isDirty || saving}
                onClick={handleReset}
                type="button"
              >
                <RotateCcw aria-hidden="true" />
                Discard changes
              </button>
              <button
                className="admin-button admin-button--primary"
                disabled={saving}
                type="submit"
              >
                <Save aria-hidden="true" />
                {saving ? "Saving…" : "Save profile"}
              </button>
            </div>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}

export default function AdminProfilePage() {
  return (
    <AdminRouteGuard>
      <AdminProfileContent />
    </AdminRouteGuard>
  );
}
