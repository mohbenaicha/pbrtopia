// What the rest of the material app may use from the compositing folder (the splat painter).
export { BRUSH_ATLAS_ERROR, type BrushAtlas } from './atlas/readBrushAtlas';
export { loadBrushAtlas } from './atlas/loadBrushAtlas';
export { DEFAULT_BRUSH, type BrushParams } from './plan/brushParams';
export { EMPTY_PALETTE, paintMaterialOf, removeMaterial, removeShape, setMaterial, setShape, shapeSlotsOf, toggleActive, toggleInvert, type Palette, type ShapeSlotNumber } from './session/palette';
export { paintEntryReason } from './session/paintEntryReason';
export { loadPaintMaps, paintedPicturesOf, planCommitPaint, type LoadedPaintMaps } from './session/commitPaint';
export { aoRegenerationSource, renderRegeneratedOcclusion, type OcclusionSource, type RegeneratedOcclusion, type RenderOcclusion } from './session/regenerateOcclusion';
export { occlusionNoteFor } from './ui/occlusionNote';
export { createPaintController, type CloneView, type PaintController, type PaintState, type PaintTool } from './ui/createPaintController';
export { PaintToolPanel } from './ui/PaintToolPanel';
export { CLONE_SHORTCUTS, PAINT_SHORTCUTS } from './ui/paintShortcuts';
export { LEFT_PANEL_FLOOR } from './ui/paintLayout';
export { createSurfacePointer, type SurfacePointer } from './ui/createSurfacePointer';
export { isEditableTarget } from './ui/brushGestures';
export { advanceAxisLock, beginAxisLock, type AxisLock } from './plan/axisLock';
export { ShapePicker } from './ui/ShapePicker';
export { MaterialPicker } from './ui/MaterialPicker';
