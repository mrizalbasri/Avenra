<script lang="ts">
  import { useI18n } from '#lib/i18n/context.js';

  // A number is enough until short semesters exist: then "3" could mean two things,
  // so the student picks the semester by name.
  let {
    value = $bindable(),
    min = 1,
    max,
    label,
    onchange,
  }: {
    value: number | null;
    min?: number;
    max: number;
    label?: string;
    onchange?: (value: number) => void;
  } = $props();
  const { t, shortTerms } = useI18n();
  let options = $derived(
    Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i),
  );
  function change(next: number) {
    if (onchange) onchange(next);
    else value = next;
  }
</script>

{#if shortTerms().length}<select
    aria-label={label}
    value={value === null ? '' : String(value)}
    onchange={(e) => change(Number(e.currentTarget.value))}
    >{#each options as term (term)}<option value={String(term)}
        >{t('common.semester', { term })}</option
      >{/each}</select
  >{:else if onchange}<input
    type="number"
    aria-label={label}
    {min}
    {max}
    {value}
    onchange={(e) => change(+e.currentTarget.value)}
  />{:else}<input
    type="number"
    aria-label={label}
    {min}
    {max}
    bind:value
    required
  />{/if}
