import { processReceiptOCR } from '../services/ocrService.js';
import ReceiptImage from '../models/ReceiptImage.js';

export const scanReceipt = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Receipt image file is required'
            });
        }

        const buffer = req.file.buffer;
        const png=buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
        const jpeg=buffer[0]===255&&buffer[1]===216&&buffer[2]===255;
        if(!png&&!jpeg)return res.status(400).json({success:false,message:'Only PNG and JPEG images are supported'});
        const result = await processReceiptOCR(buffer);

        if (!result.success) {
            return res.status(500).json({
                success: false,
                message: result.error || 'Failed to parse receipt'
            });
        }

        // Store metadata record in MongoDB
        let receiptRecord = null;
        try {
            receiptRecord = await ReceiptImage.create({
                userId: req.user.userId,
                originalName: req.file.originalname || 'receipt.png',
                image:buffer,contentType:png?'image/png':'image/jpeg',
                extractedData: result.data
            });
        } catch (dbErr) {
            console.error('Failed to store receipt');
            return res.status(503).json({success:false,message:'Unable to store receipt'});
        }

        res.status(200).json({
            success: true,
            message: 'Receipt scanned successfully',
            data: {
                ...result.data,
                receiptId: receiptRecord?._id || null
            }
        });
    } catch (error) {
        console.error('OCR Controller Error:', error);
        res.status(500).json({
            success: false,
            message: 'Error processing receipt scan'
        });
    }
};

export default {
    scanReceipt
};
