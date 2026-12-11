import { defineComponent, ref, watchEffect, useId, type PropType, type VNodeChild } from 'vue';

export const ToolbarMenu = defineComponent({
  props: {
    label: { type: String, required: true },
    trigger: [Object, Array, String] as PropType<VNodeChild>,
    closeOnMouseLeave: Boolean,
  },
  setup(props, { slots }) {
    const open = ref(false);
    const root = ref<HTMLDivElement>();
    const button = ref<HTMLButtonElement>();
    const id = useId();

    watchEffect(onCleanup => {
      if (!open.value) return;
      function closeOutside(event: Event) {
        if (!root.value?.contains(event.target as Node)) open.value = false;
      }
      function escape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        open.value = false;
        button.value?.focus();
      }
      document.addEventListener('pointerdown', closeOutside);
      document.addEventListener('focusin', closeOutside);
      document.addEventListener('keydown', escape);
      onCleanup(() => {
        document.removeEventListener('pointerdown', closeOutside);
        document.removeEventListener('focusin', closeOutside);
        document.removeEventListener('keydown', escape);
      });
    });

    return () => <div class="toolbar-menu" ref={root} onPointerleave={event => {
      if (props.closeOnMouseLeave && event.pointerType === 'mouse') open.value = false;
    }}>
      <button type="button" class="orbit-nav-button toolbar-trigger" aria-label={props.label}
        aria-expanded={open.value} aria-controls={id} ref={button} onClick={() => { open.value = !open.value; }}>
        {slots.trigger?.() ?? props.trigger}
      </button>
      <div class="toolbar-popup" id={id} hidden={!open.value} onClick={event => {
        if ((event.target as Element).closest('a[href]')) open.value = false;
      }}>{slots.default?.()}</div>
    </div>;
  },
});
