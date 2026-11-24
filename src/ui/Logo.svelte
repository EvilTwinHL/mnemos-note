<script lang="ts">
  // Логотип Mnemos Note: чорна обводка, біла середина з трьома смугами й жовта точка
  let { size = 24 }: { size?: number } = $props()
</script>

<svg class="logo" width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
  <rect x="32" y="32" width="448" height="448" rx="120" fill="#fff" stroke="#17181c" stroke-width="28" />
  <path d="M148 148h216M148 222h216M148 296h112" stroke="#17181c" stroke-width="28" stroke-linecap="round" fill="none" />
  <circle cx="364" cy="364" r="50" fill="#f5c518" stroke="#17181c" stroke-width="16" />
</svg>

<style>
  .logo {
    flex: none;
    display: block;
  }
</style>