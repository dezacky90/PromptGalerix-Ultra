import React from 'react';
import { useNavigate } from 'react-router-dom';
import PricingSection from '../components/pricing/PricingSection';
import { useSubscription } from '../hooks/useSubscription';
import { supabase } from '../lib/supabase';
import { useEffect, useState } from 'react';

export default function PricingPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | undefined>();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const { priceId } = useSubscription(userId);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUserId(session.user.id);
        setIsAuthenticated(true);
      }
    });
  }, []);

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <PricingSection
        currentPriceId={priceId}
        isAuthenticated={isAuthenticated}
        onAuthRequired={() => navigate('/login')}
      />
    </div>
  );
}