<script lang="ts">
  import { useI18n } from '#lib/i18n/context.js';

  // How the program runs its semesters. `invalid` marks a short semester list that
  // parseShortAfter rejects or that lies beyond the study period.
  let {
    system = $bindable(),
    shortAfter = $bindable(),
    shortCap = $bindable(),
    invalid,
  }: {
    system: 'free' | 'package';
    shortAfter: string;
    shortCap: number | null;
    invalid: boolean;
  } = $props();
  const { t } = useI18n();
</script>

<div class="field-block">
  <label
    >{t('calendar.system')}<select bind:value={system}
      ><option value="free">{t('calendar.system_free')}</option><option
        value="package">{t('calendar.system_package')}</option
      ></select
    ></label
  >
</div>
<div class="field-block">
  <label
    >{t('calendar.short_after')}<input
      bind:value={shortAfter}
      placeholder={t('calendar.short_placeholder')}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={invalid ? 'shortAfter-error' : undefined}
    /></label
  >{#if invalid}<p class="field-error" id="shortAfter-error">
      {t('calendar.short_invalid')}
    </p>{/if}
</div>
{#if shortAfter.trim()}<div class="field-block">
    <label
      >{t('calendar.short_cap')}<input
        type="number"
        min="1"
        max="24"
        bind:value={shortCap}
        required
      /></label
    >
  </div>{/if}
