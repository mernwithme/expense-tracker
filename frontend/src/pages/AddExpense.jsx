import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import expenseService from '../services/expenseService';
import api from '../services/api';
import Footer from '../components/Common/Footer';
import ReceiptScanModal from '../components/ReceiptScanModal';
import VoiceEntryModal from '../components/VoiceEntryModal';

import { categoriesForType, validCategory } from "../utils/categories";

const AddExpense = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [isOcrOpen, setIsOcrOpen] = useState(false);
    const [isVoiceOpen, setIsVoiceOpen] = useState(false);

    const prefill = location.state?.prefill;

    const editId=location.state?.editId;
    const normalize=p=> {
        const type=p?.type==='Income'?'Income':'Expense';
        return {amount:p?.amount||'',category:p && !validCategory(type,p.category)?'':p?.category||'Others',description:p?.description||p?.merchantName||'',date:(p?.date||new Date().toISOString()).slice(0,10),type,merchant:p?.merchant||p?.merchantName||'',gst:p?.gst||'',receiptId:p?.receiptId||'',walletId:p?.walletId||'',paymentMethod:p?.paymentMethod||''};
    };
    const [formData,setFormData]=useState(()=>normalize(prefill));
    const [wallets,setWallets]=useState([]);
    useEffect(()=>{api.get('/wallets').then(r=>setWallets(r.data.data)).catch(()=>{});},[]);
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(old => ({
            ...old, [name]: value,
            ...(name === 'type' && !validCategory(value, old.category) ? { category: '' } : {})
        }));
        setError('');
        setSuccess('');
    };

    const handleAutoFill = (data) => {
        setFormData(old=>({...old,...normalize(data),walletId:old.walletId}));
        setSuccess('Form auto-filled! Please review and save.');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validCategory(formData.type, formData.category)) {
            setError('Choose a valid category for the transaction type.');
            return;
        }
        setLoading(true);
        setError('');

        try {
            if(editId) await expenseService.updateExpense(editId,formData);
            else await expenseService.createExpense(formData);
            setSuccess('Transaction saved successfully!');
            setFormData(normalize(null));
            setTimeout(() => navigate('/expenses'), 700);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to add expense');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    return (
        <div className="min-vh-100 bg-gradient-light d-flex flex-column">
            <header className="bg-white shadow-sm">
                <div className="container-fluid px-3 px-sm-5 px-lg-8 py-3">
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                        <div>
                            <h1 className="fs-2 fw-bold text-gray-900 mb-0">ExpenseIQ</h1>
                            <p className="small text-gray-600 mb-0">Welcome, {user?.name}!</p>
                        </div>
                        <div className="d-flex gap-3">
                            <Link
                                to="/dashboard"
                                className="btn btn-outline-secondary px-4 py-2"
                            >
                                ← Back to Dashboard
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="btn btn-outline-secondary px-4 py-2"
                            >
                                Logout
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            <main className="container px-3 px-sm-5 py-4 flex-grow-1" style={{ maxWidth: '48rem' }}>
                <div className="bg-white rounded-3 shadow p-4 p-md-5">
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
                        <h2 className="fs-3 fw-bold text-gray-900 mb-0">{editId?"Edit transaction":"Add transaction"}</h2>

                        {/* Quick Auto-Fill Buttons */}
                        <div className="d-flex gap-2">
                            <button
                                type="button"
                                onClick={() => setIsVoiceOpen(true)}
                                className="btn btn-outline-success btn-sm d-flex align-items-center gap-1"
                            >
                                🎤 Voice Entry
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsOcrOpen(true)}
                                className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                            >
                                📷 Scan Receipt
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="alert alert-danger border border-danger mb-4" role="alert">
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="alert alert-success border border-success mb-4" role="alert">
                            {success}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="row g-3 mb-3">
                          <div className="col-sm-6"><label className="form-label" htmlFor="type">Transaction type</label><select id="type" name="type" className="form-select" value={formData.type} onChange={handleChange}><option>Expense</option><option>Income</option></select></div>
                          <div className="col-sm-6"><label className="form-label" htmlFor="walletId">Wallet</label><select id="walletId" name="walletId" className="form-select" value={formData.walletId} onChange={handleChange}><option value="">Unassigned</option>{wallets.map(w=><option key={w._id} value={w._id}>{w.name}</option>)}</select></div>
                          <div className="col-sm-6"><label className="form-label" htmlFor="merchant">Merchant</label><input id="merchant" name="merchant" className="form-control" maxLength={120} value={formData.merchant} onChange={handleChange}/></div>
                          <div className="col-sm-6"><label className="form-label" htmlFor="paymentMethod">Payment method</label><select id="paymentMethod" name="paymentMethod" className="form-select" value={formData.paymentMethod} onChange={handleChange}><option value="">Unspecified</option>{['Cash','UPI','Card','Bank','Other'].map(v=><option key={v}>{v}</option>)}</select></div>
                          <div className="col-sm-6"><label className="form-label" htmlFor="gst">GSTIN (optional)</label><input id="gst" name="gst" className="form-control" value={formData.gst} onChange={handleChange}/></div>
                        </div>
                        {formData.receiptId&&<p className="text-success small">Receipt attached — review extracted information before saving.</p>}

                        <div className="mb-4">
                            <label htmlFor="amount" className="form-label small fw-medium text-gray-700">
                                Amount (₹) *
                            </label>
                            <input
                                type="number"
                                id="amount"
                                name="amount"
                                required
                                min="0.01"
                                step="0.01"
                                value={formData.amount}
                                onChange={handleChange}
                                className="form-control"
                                placeholder="0.00"
                            />
                        </div>

                        <div className="mb-4">
                            <label htmlFor="category" className="form-label small fw-medium text-gray-700">
                                Category *
                            </label>
                            <select
                                id="category"
                                name="category"
                                required
                                value={formData.category}
                                onChange={handleChange}
                                className="form-select"
                            >
                                <option value="" disabled>Choose a category</option>
                                {categoriesForType(formData.type).map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="mb-4">
                            <label htmlFor="description" className="form-label small fw-medium text-gray-700">
                                Description *
                            </label>
                            <textarea
                                id="description"
                                name="description"
                                required
                                rows="3"
                                value={formData.description}
                                onChange={handleChange}
                                className="form-control"
                                placeholder="What was this expense for?"
                            />
                        </div>

                        <div className="mb-4">
                            <label htmlFor="date" className="form-label small fw-medium text-gray-700">
                                Date *
                            </label>
                            <input
                                type="date"
                                id="date"
                                name="date"
                                required
                                value={formData.date}
                                onChange={handleChange}
                                max={new Date().toISOString().split('T')[0]}
                                className="form-control"
                            />
                        </div>

                        <div className="d-flex gap-3">
                            <button
                                type="submit"
                                disabled={loading}
                                className="btn btn-primary flex-fill py-3 fw-medium"
                            >
                                {loading ? 'Saving...' : 'Save transaction'}
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/dashboard')}
                                className="btn btn-outline-secondary px-5 py-3 fw-medium"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            </main>

            <ReceiptScanModal
                isOpen={isOcrOpen}
                onClose={() => setIsOcrOpen(false)}
                onApplyData={handleAutoFill}
            />

            <VoiceEntryModal
                isOpen={isVoiceOpen}
                onClose={() => setIsVoiceOpen(false)}
                onApplyData={handleAutoFill}
            />

            <Footer />
        </div>
    );
};

export default AddExpense;
