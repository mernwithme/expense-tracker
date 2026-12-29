import express from 'express';
import multer from 'multer';
import ReceiptImage from '../models/ReceiptImage.js';
import { scanReceipt } from '../controllers/ocrController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 } // 10MB limit
});

router.use(authenticateToken);
router.post('/scan', upload.single('receipt'), scanReceipt);
router.get('/:id',async(req,res,next)=>{try{const r=await ReceiptImage.findOne({_id:req.params.id,userId:req.user.userId}).select('+image');if(!r?.image)return res.status(404).json({success:false,message:'Receipt unavailable'});res.set('Cache-Control','private, no-store').type(r.contentType).send(r.image);}catch(e){next(e);}});

export default router;
