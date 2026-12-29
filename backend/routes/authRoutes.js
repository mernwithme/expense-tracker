import express from 'express';
import { register, login, refreshToken, logout, getProfile } from '../controllers/authController.js';
import { sendOtp, verifyOtp, resendOtp } from '../controllers/otpController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { validate, registerValidation, loginValidation, sendOtpValidation, verifyOtpValidation, resendOtpValidation } from '../middleware/validateMiddleware.js';

import { rateLimit, requireTrustedOrigin } from '../middleware/security.js';
const router = express.Router();
router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.use(requireTrustedOrigin);
const authLimit=rateLimit({limit:30,windowMs:600000});
const otpLimit=rateLimit({limit:12,windowMs:600000,key:req=>req.ip+':'+String(req.body?.email||'')});

// OTP verification routes (public)
router.post('/send-otp', authLimit, otpLimit, validate(sendOtpValidation), sendOtp);
router.post('/verify-otp', authLimit, otpLimit, validate(verifyOtpValidation), verifyOtp);
router.post('/resend-otp', authLimit, otpLimit, validate(resendOtpValidation), resendOtp);

// Auth routes
router.post('/register', authLimit, validate(registerValidation), register);
router.post('/login', authLimit, validate(loginValidation), login);
// Separate from password/OTP attempts: ordinary refreshes must not consume login quota.
const refreshLimit = rateLimit({ limit: 120, windowMs: 60000 });
router.post('/refresh', refreshLimit, refreshToken);
router.post('/logout', logout);
router.get('/profile', authenticateToken, getProfile);

export default router;
