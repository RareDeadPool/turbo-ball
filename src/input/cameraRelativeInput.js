/**
 * Shared pure-math camera-relative directional steering helper used by both
 * keyboard (WASD / Arrow keys) and the fixed mobile virtual joystick.
 *
 * - On ground: pushes car smoothly toward any 360° screen direction relative to cameraYaw.
 *   Uses handbrake automatically for tight U-turns when already carrying speed.
 * - Airborne or vertical: falls back smoothly to direct pitch / yaw / roll controls.
 */
export function applyCameraRelativeSteering(jx, jy, base = {}, ctx = null) {
  const mag = Math.min(1, Math.hypot(jx, jy));
  if (mag <= 0.01) return base;

  const out = { ...base };
  if (ctx?.carGrounded && ctx.carQuat && Number.isFinite(ctx.cameraYaw)) {
    const q = ctx.carQuat;
    // Car local forward (+Z) projected onto world XZ plane
    const fx = 2 * (q.x * q.z + q.w * q.y);
    const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const fLen = Math.hypot(fx, fz);

    if (fLen > 0.25) {
      const carFwdX = fx / fLen;
      const carFwdZ = fz / fLen;
      // Camera XZ screen basis (matches GameCamera._viewForward)
      const camFwdX = Math.sin(ctx.cameraYaw);
      const camFwdZ = Math.cos(ctx.cameraYaw);
      const camRightX = -camFwdZ;
      const camRightZ = camFwdX;

      const desX = camFwdX * jy + camRightX * jx;
      const desZ = camFwdZ * jy + camRightZ * jx;
      const dLen = Math.hypot(desX, desZ) || 1;
      const dirX = desX / dLen;
      const dirZ = desZ / dLen;

      // Verified CarController sign: crossY > 0 => steerRight (+), crossY < 0 => steerLeft (-)
      const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
      const crossY = carFwdX * dirZ - carFwdZ * dirX;
      const angleErr = Math.atan2(crossY, forwardDot);

      const steer = Math.max(-1, Math.min(1, angleErr / 0.72));
      const sharpTurn = forwardDot < -0.25 && (ctx.carSpeed ?? 0) > 5.0;

      out.analogThrottle = Math.max(0.28, mag);
      out.analogSteer = Math.abs(angleErr) < 0.04 ? 0 : steer;
      out.accelerate = true;
      out.brake = false;
      out.steerLeft = steer < -0.14;
      out.steerRight = steer > 0.14;
      if (sharpTurn) out.handbrake = true;
      return out;
    }
  }

  // Airborne / vertical fallback: direct joystick pitch/yaw
  out.analogSteer = jx;
  out.analogThrottle = jy;
  out.accelerate = jy > 0.12;
  out.brake = jy < -0.18;
  out.steerLeft = jx < -0.1;
  out.steerRight = jx > 0.1;
  return out;
}
