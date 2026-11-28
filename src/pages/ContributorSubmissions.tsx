import { ContributorLayout } from '../components/ContributorLayout';
import ContributorHub from './ContributorHub';

export function ContributorSubmissions() {
  return (
    <ContributorLayout>
      <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
        <ContributorHub />
      </div>
    </ContributorLayout>
  );
}
