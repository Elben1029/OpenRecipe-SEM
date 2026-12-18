"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import {
  RecipePhotosManager,
  type ManagedRecipeImage,
} from "@/features/media/components/recipe-photos-manager";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { RecipeDifficulty, RecipeStatus } from "@/db/schema";
import {
  publishRecipeAction,
  saveRecipeAction,
  unpublishRecipeAction,
} from "@/features/recipes/actions";
import type { ActiveCategoryOption, EditableRecipeData } from "@/features/recipes/service";
import { parseIngredientLines, parseStepLines } from "@/features/recipes/validation";
import { cn, formatDifficultyLabel, formatDurationMinutes } from "@/lib/utils";

const STEPS = [
  { id: 1, title: "Basic information" },
  { id: 2, title: "Photos" },
  { id: 3, title: "Ingredients" },
  { id: 4, title: "Instructions" },
  { id: 5, title: "Review & publish" },
] as const;

interface RecipeEditorFormProps {
  categories: ActiveCategoryOption[];
  initialRecipe?: EditableRecipeData;
}

function formatIngredientsToText(ingredients: EditableRecipeData["ingredients"]): string {
  return ingredients
    .map((item) => {
      const amount = [
        item.quantity != null ? String(item.quantity) : "",
        item.unit,
        item.quantityText,
      ]
        .filter((part) => part.trim().length > 0)
        .join(" ");
      const base = amount ? `${amount} ${item.name}` : item.name;
      const withNotes = item.notes ? `${base}, ${item.notes}` : base;
      return item.isOptional ? `${withNotes} (optional)` : withNotes;
    })
    .join("\n");
}

function formatStepsToText(steps: EditableRecipeData["steps"]): string {
  return steps.map((item) => item.instruction).join("\n\n");
}

export function RecipeEditorForm({ categories, initialRecipe }: RecipeEditorFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState<number>(1);
  const [recipeId, setRecipeId] = useState<string | undefined>(initialRecipe?.id);
  const [version, setVersion] = useState<number | undefined>(initialRecipe?.version);
  const [status, setStatus] = useState<RecipeStatus>(initialRecipe?.status ?? "draft");

  // Basic fields
  const [title, setTitle] = useState(initialRecipe?.title ?? "");
  const [description, setDescription] = useState(initialRecipe?.description ?? "");
  const [prepTime, setPrepTime] = useState(
    initialRecipe?.prepTime != null ? String(initialRecipe.prepTime) : "",
  );
  const [cookTime, setCookTime] = useState(
    initialRecipe?.cookTime != null ? String(initialRecipe.cookTime) : "",
  );
  const [servings, setServings] = useState(
    initialRecipe?.servings != null ? String(initialRecipe.servings) : "2",
  );
  const [difficulty, setDifficulty] = useState<RecipeDifficulty | "">(
    initialRecipe?.difficulty ?? "easy",
  );
  const [language, setLanguage] = useState(initialRecipe?.language ?? "en");
  const [origin, setOrigin] = useState(initialRecipe?.origin ?? "");
  const [categoryIds, setCategoryIds] = useState<string[]>(initialRecipe?.categoryIds ?? []);

  // Ingredients & steps (simple one-per-line text inputs)
  const [ingredientsText, setIngredientsText] = useState(
    initialRecipe ? formatIngredientsToText(initialRecipe.ingredients) : "",
  );
  const [stepsText, setStepsText] = useState(
    initialRecipe ? formatStepsToText(initialRecipe.steps) : "",
  );

  // Additional metadata
  const [tips, setTips] = useState(initialRecipe?.tips ?? "");
  const [allergenNotes, setAllergenNotes] = useState(initialRecipe?.allergenNotes ?? "");
  const [sourceCredit, setSourceCredit] = useState(initialRecipe?.sourceCredit ?? "");
  const [sourceUrl, setSourceUrl] = useState(initialRecipe?.sourceUrl ?? "");

  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [images, setImages] = useState<ManagedRecipeImage[]>(initialRecipe?.images ?? []);

  const parsedIngredients = parseIngredientLines(ingredientsText);
  const parsedSteps = parseStepLines(stepsText);

  async function ensureDraftIdForUpload(): Promise<string | null> {
    if (recipeId) return recipeId;
    if (!title.trim()) return null;
    const res = await saveRecipeAction({ input: buildPayload() });
    if (!res.ok) {
      setFormError(res.message);
      setFieldErrors(res.fieldErrors ?? {});
      return null;
    }
    setRecipeId(res.data.id);
    setVersion(res.data.version);
    setStatus(res.data.status);
    router.replace(`/my-recipes/${res.data.id}/edit`);
    return res.data.id;
  }

  function toggleCategory(id: string) {
    setCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function buildPayload() {
    const parseOptInt = (val: string) => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    };

    return {
      title,
      description,
      prepTime: parseOptInt(prepTime),
      cookTime: parseOptInt(cookTime),
      servings: parseOptInt(servings),
      difficulty: difficulty || null,
      language: language || "en",
      origin,
      tips,
      allergenNotes,
      sourceCredit,
      sourceUrl,
      categoryIds,
      ingredients: parseIngredientLines(ingredientsText).map((line) => ({
        name: line,
        quantity: null,
        unit: null,
        quantityText: null,
        notes: null,
        isOptional: false,
      })),
      steps: parseStepLines(stepsText).map((instruction) => ({
        instruction,
        durationSeconds: null,
      })),
    };
  }

  function handleSave(andPublish = false) {
    setFormError(null);
    setFieldErrors({});

    startTransition(async () => {
      const saveResult = await saveRecipeAction({
        recipeId,
        expectedVersion: version,
        input: buildPayload(),
      });

      if (!saveResult.ok) {
        setFormError(saveResult.message);
        setFieldErrors(saveResult.fieldErrors ?? {});
        toast({
          title: "Could not save recipe",
          description: saveResult.message,
          variant: "error",
        });
        return;
      }

      const savedId = saveResult.data.id;
      const savedVersion = saveResult.data.version;
      setRecipeId(savedId);
      setVersion(savedVersion);
      setStatus(saveResult.data.status);

      if (!andPublish) {
        toast({
          title: status === "published" ? "Recipe updated" : "Draft saved",
          description: "Your changes have been saved safely.",
          variant: "success",
        });
        if (!initialRecipe) {
          router.replace(`/my-recipes/${savedId}/edit`);
        }
        return;
      }

      const pubResult = await publishRecipeAction(savedId, savedVersion);
      if (!pubResult.ok) {
        setFormError(pubResult.message);
        setFieldErrors(pubResult.fieldErrors ?? {});
        toast({ title: "Cannot publish yet", description: pubResult.message, variant: "error" });
        if (!initialRecipe) {
          router.replace(`/my-recipes/${savedId}/edit`);
        }
        return;
      }

      setVersion(pubResult.data.version);
      setStatus("published");
      toast({
        title: "Recipe published",
        description: "Your recipe is now publicly discoverable.",
        variant: "success",
      });
      router.push("/my-recipes");
      router.refresh();
    });
  }

  function handleUnpublish() {
    if (!recipeId || version == null) return;
    setFormError(null);
    startTransition(async () => {
      const result = await unpublishRecipeAction(recipeId, version);
      if (!result.ok) {
        setFormError(result.message);
        toast({ title: "Could not unpublish", description: result.message, variant: "error" });
        return;
      }
      setVersion(result.data.version);
      setStatus("draft");
      toast({
        title: "Moved back to drafts",
        description: "This recipe is no longer publicly visible.",
        variant: "info",
      });
      router.refresh();
    });
  }

  const currentStepMeta = STEPS[step - 1] ?? STEPS[0];
  const totalMinutes =
    (Number(prepTime) || 0) + (Number(cookTime) || 0) > 0
      ? (Number(prepTime) || 0) + (Number(cookTime) || 0)
      : null;

  return (
    <div className="space-y-6">
      {/* Progress indicator (Document 05 §07) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-primary">
            Step {step} of {STEPS.length} &middot; {currentStepMeta.title}
          </span>
          <Badge variant={status === "published" ? "success" : "sage"}>
            {status === "published" ? "Published" : "Private draft"}
          </Badge>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${(step / STEPS.length) * 100}%` }}
          />
        </div>
        <nav aria-label="Recipe form sections" className="hidden gap-2 md:flex">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              aria-current={step === s.id ? "step" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                step === s.id
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              <span>{s.id}.</span>
              <span>{s.title}</span>
            </button>
          ))}
        </nav>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-[12px] border border-destructive/30 bg-destructive-surface px-4 py-3 text-sm text-destructive"
        >
          <p className="font-medium">{formError}</p>
          {Object.keys(fieldErrors).length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {Object.entries(fieldErrors).map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Step 1: Basic information */}
      {step === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
            <CardDescription>
              Start with a clear dish name and practical details. You can save as a draft at any
              time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <FormField id="recipe-title" label="Recipe name" required error={fieldErrors.title}>
              <Input
                id="recipe-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Grandma's Ayam Masak Kicap"
                maxLength={120}
                aria-invalid={Boolean(fieldErrors.title)}
              />
            </FormField>

            <FormField
              id="recipe-description"
              label="Short description"
              hint="Briefly describe the dish, texture, or when you like to serve it."
              error={fieldErrors.description}
            >
              <Textarea
                id="recipe-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Comforting sweet soy braised chicken with garlic and onion..."
                maxLength={1000}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField id="recipe-prep" label="Prep time (min)" error={fieldErrors.prepTime}>
                <Input
                  id="recipe-prep"
                  type="number"
                  min={0}
                  max={1440}
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value)}
                  placeholder="10"
                />
              </FormField>

              <FormField id="recipe-cook" label="Cook time (min)" error={fieldErrors.cookTime}>
                <Input
                  id="recipe-cook"
                  type="number"
                  min={0}
                  max={2880}
                  value={cookTime}
                  onChange={(e) => setCookTime(e.target.value)}
                  placeholder="20"
                />
              </FormField>

              <FormField id="recipe-servings" label="Servings" error={fieldErrors.servings}>
                <Input
                  id="recipe-servings"
                  type="number"
                  min={1}
                  max={100}
                  value={servings}
                  onChange={(e) => setServings(e.target.value)}
                  placeholder="2"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField id="recipe-difficulty" label="Difficulty" error={fieldErrors.difficulty}>
                <select
                  id="recipe-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as RecipeDifficulty | "")}
                  className="flex min-h-11 w-full rounded-[10px] border border-border bg-card px-3.5 py-2 text-sm text-foreground"
                >
                  <option value="">Select difficulty</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </FormField>

              <FormField id="recipe-language" label="Language">
                <select
                  id="recipe-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="flex min-h-11 w-full rounded-[10px] border border-border bg-card px-3.5 py-2 text-sm text-foreground"
                >
                  <option value="en">English</option>
                  <option value="ms">Bahasa Melayu</option>
                </select>
              </FormField>

              <FormField id="recipe-origin" label="Regional origin" hint="Optional">
                <Input
                  id="recipe-origin"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="e.g., Sabah, Malaysia"
                  maxLength={80}
                />
              </FormField>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Categories</p>
              {fieldErrors.categoryIds ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {fieldErrors.categoryIds}
                </p>
              ) : null}
              {categories.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                  No categories have been created yet. An administrator needs to add at least one
                  category under Admin &rarr; Categories before recipes can be published.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const selected = categoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        aria-pressed={selected}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-card text-foreground hover:border-primary/40",
                        )}
                      >
                        {selected ? <Check className="size-3.5" aria-hidden="true" /> : null}
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 2: Photos */}
      {step === 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Photos</CardTitle>
            <CardDescription>
              Published recipes require one cover photo and may include up to four extra gallery
              photos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <RecipePhotosManager
              recipeId={recipeId}
              recipeStatus={status}
              images={images}
              onEnsureDraftId={ensureDraftIdForUpload}
              onImagesChange={setImages}
            />
            {fieldErrors.coverImage ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {fieldErrors.coverImage}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Step 3: Ingredients */}
      {step === 3 ? (
        <Card>
          <CardHeader>
            <CardTitle>Ingredients</CardTitle>
            <CardDescription>
              Type or paste your ingredients — one per line. Blank lines and bullet symbols are
              cleaned up automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="recipe-ingredients"
              label="Ingredient list"
              required
              error={fieldErrors.ingredients}
              hint={`${parsedIngredients.length} ${parsedIngredients.length === 1 ? "ingredient" : "ingredients"} detected`}
            >
              <Textarea
                id="recipe-ingredients"
                rows={10}
                className="min-h-[240px] leading-relaxed"
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder={
                  "600 g chicken, cut into bite-sized pieces\n3 tbsp dark soy sauce\n4 cloves garlic, minced\n1 medium onion, sliced\nSalt to taste"
                }
              />
            </FormField>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 4: Instructions */}
      {step === 4 ? (
        <Card>
          <CardHeader>
            <CardTitle>Cooking instructions</CardTitle>
            <CardDescription>
              Type or paste your cooking steps — one step per line. Step numbers and bullets are
              added automatically when published.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              id="recipe-steps"
              label="Cooking steps"
              required
              error={fieldErrors.steps}
              hint={`${parsedSteps.length} ${parsedSteps.length === 1 ? "step" : "steps"} detected`}
            >
              <Textarea
                id="recipe-steps"
                rows={12}
                className="min-h-[260px] leading-relaxed"
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                placeholder={
                  "Heat oil in a wok over medium-high heat and sauté garlic and shallots until fragrant.\nAdd the chicken pieces and stir-fry for 5 minutes until lightly browned.\nPour in the soy sauce and water, then simmer for 15 minutes until tender.\nServe warm with steamed rice."
                }
              />
            </FormField>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 5: Review & publish */}
      {step === 5 ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Tips, allergens & attribution</CardTitle>
              <CardDescription>
                Optional notes that help others cook safely and credit adapted recipes properly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="recipe-tips" label="Cooking tips">
                <Textarea
                  id="recipe-tips"
                  value={tips}
                  onChange={(e) => setTips(e.target.value)}
                  placeholder="Optional substitutions or serving suggestions..."
                />
              </FormField>

              <FormField
                id="recipe-allergens"
                label="Allergen notes"
                hint="Contributor-provided guidance (not independently verified)."
              >
                <Input
                  id="recipe-allergens"
                  value={allergenNotes}
                  onChange={(e) => setAllergenNotes(e.target.value)}
                  placeholder="e.g., Contains soy and shellfish"
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField id="recipe-source-credit" label="Source credit">
                  <Input
                    id="recipe-source-credit"
                    value={sourceCredit}
                    onChange={(e) => setSourceCredit(e.target.value)}
                    placeholder="e.g., Adapted from Ibu's notebook"
                  />
                </FormField>
                <FormField id="recipe-source-url" label="Source URL" error={fieldErrors.sourceUrl}>
                  <Input
                    id="recipe-source-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </FormField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recipe preview</CardTitle>
              <CardDescription>Review how your recipe reads before publishing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <h3 className="font-serif text-2xl font-medium text-primary">
                  {title.trim() || "Untitled recipe"}
                </h3>
                {description.trim() ? (
                  <p className="mt-1 text-sm text-muted-foreground">{description.trim()}</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {totalMinutes != null ? (
                    <Badge variant="neutral">{formatDurationMinutes(totalMinutes)}</Badge>
                  ) : null}
                  {difficulty ? (
                    <Badge variant="sage">{formatDifficultyLabel(difficulty)}</Badge>
                  ) : null}
                  {servings ? <Badge variant="neutral">{servings} servings</Badge> : null}
                </div>
              </div>

              <div className="grid gap-6 border-t border-border pt-5 md:grid-cols-12">
                <div className="space-y-2 md:col-span-5">
                  <h4 className="font-serif text-lg font-medium text-primary">Ingredients</h4>
                  {parsedIngredients.length > 0 ? (
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">
                      {parsedIngredients.map((line, index) => (
                        <li key={`${index}-${line}`}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No ingredients added yet.</p>
                  )}
                </div>

                <div className="space-y-2 md:col-span-7">
                  <h4 className="font-serif text-lg font-medium text-primary">Instructions</h4>
                  {parsedSteps.length > 0 ? (
                    <ol className="list-decimal space-y-2 pl-5 text-sm">
                      {parsedSteps.map((instruction, index) => (
                        <li key={`${index}-${instruction}`}>{instruction}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">No instructions added yet.</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Footer navigation & save/publish actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <div className="flex flex-wrap items-center gap-2">
          {step > 1 ? (
            <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
              Previous
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={() => handleSave(false)}
          >
            {isPending ? "Saving..." : status === "published" ? "Save changes" : "Save draft"}
          </Button>
          {status === "published" && recipeId ? (
            <Button type="button" variant="ghost" disabled={isPending} onClick={handleUnpublish}>
              Unpublish
            </Button>
          ) : null}
        </div>

        <div>
          {step < STEPS.length ? (
            <Button type="button" onClick={() => setStep((s) => s + 1)}>
              Continue
            </Button>
          ) : status !== "published" ? (
            <Button type="button" disabled={isPending} onClick={() => handleSave(true)}>
              {isPending ? "Publishing..." : "Publish recipe"}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
