import { type Ref, ref } from "vue";

/** A form's validation errors, shown only once the user has tried to submit. */
export function useSubmitErrors(): {
  submitted: Ref<boolean>;
  shown: (error: string | undefined) => string | undefined;
} {
  const submitted = ref(false);
  const shown = (error: string | undefined): string | undefined =>
    submitted.value ? error : undefined;
  return { submitted, shown };
}
