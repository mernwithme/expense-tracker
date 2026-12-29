import mongoose from 'mongoose';
import { categories, validCategory } from '../utils/categories.js';

const expenseSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'User ID is required'],
        index: true
    },
    amount: {
        type: Number,
        required: [true, 'Amount is required'],
        min: [0.01, 'Amount must be greater than 0'],
        validate: {
            validator: function (value) {
                return Number.isFinite(value) && value > 0;
            },
            message: 'Amount must be a valid positive number'
        }
    },
    amountMinor: { type: Number, min: 1, validate: Number.isSafeInteger },
    walletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', index: true },
    receiptId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReceiptImage' },
    paymentMethod: { type: String, enum: ['Cash', 'UPI', 'Card', 'Bank', 'Other', ''], default: '' },
    importBatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'ImportBatch' },
    sourceKey: { type: String },
    category: {
        type: String,
        required: [true, 'Category is required'],
        enum: {
            values: categories,
            message: '{VALUE} is not a valid category'
        },
        validate: {
            validator: function (value) {
                // Do not rewrite or invalidate untouched legacy documents.
                return (!this.isNew && !this.isModified('category') && !this.isModified('type'))
                    || validCategory(this.type || 'Expense', value);
            },
            message: 'Choose a valid category for the transaction type.'
        },
        index: true
    },
    description: {
        type: String,
        required: [true, 'Description is required'],
        trim: true,
        maxlength: [200, 'Description cannot exceed 200 characters']
    },
    date: {
        type: Date,
        required: [true, 'Date is required'],
        default: Date.now,
        index: true
    },
    type: {
        type: String,
        enum: ['Expense', 'Income'],
        default: 'Expense'
    },
    merchant: {
        type: String,
        default: ''
    },
    gst: {
        type: String,
        default: ''
    },
    receiptUrl: {
        type: String,
        default: ''
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Compound index for efficient queries by user and date
expenseSchema.index({ userId: 1, date: -1 });

// Compound index for category-wise queries
expenseSchema.index({ userId: 1, category: 1, date: -1 });

// Update the updatedAt timestamp before saving
expenseSchema.pre('save', function () {
    this.updatedAt = Date.now();
});

expenseSchema.index({userId:1,sourceKey:1},{unique:true,partialFilterExpression:{sourceKey:{$type:'string'}}});
expenseSchema.index({userId:1,walletId:1,date:-1});
const Expense = mongoose.model('Expense', expenseSchema);

export default Expense;
