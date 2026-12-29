import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ children }) => {
    const { isAuthenticated, loading, restoreError, retryRestore } = useAuth();

    if (loading) {
        return (
            <div className="min-vh-100 d-flex align-items-center justify-content-center">
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
            </div>
        );
    }

    if (restoreError) {
        return (
            <main className="min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3 p-4">
                <p role="alert" className="alert alert-warning">{restoreError}</p>
                <button className="btn btn-primary" onClick={retryRestore}>Retry session</button>
                <Link to="/login">Sign in instead</Link>
            </main>
        );
    }
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return children;
};

export default ProtectedRoute;
