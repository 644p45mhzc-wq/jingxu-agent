import json
import unittest
from unittest.mock import AsyncMock, patch
from datetime import timedelta
from fastapi.testclient import TestClient
from backend.main import app
from backend.scheduling import today_shanghai


class LanguageContractTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.profile = {'major': 'Computer Science', 'grade': '大二', 'skills': 'Python'}

    def test_chat_uses_selected_language_without_changing_source_data(self):
        body = {'contest_id': 'cumcm', 'language': 'en', 'profile': self.profile,
                'messages': [{'role': 'user', 'content': 'How should I start?'}]}
        with patch('backend.main.deepseek', new=AsyncMock(return_value='Start with a baseline.')) as model:
            result = self.client.post('/api/chat', json=body)
        self.assertEqual(result.status_code, 200)
        self.assertIn('Respond in English', model.call_args.args[0][0]['content'])
        self.assertIn('全国大学生数学建模竞赛', model.call_args.args[0][0]['content'])

    def test_ai_plan_requests_english_output(self):
        day = today_shanghai().isoformat()
        body = {**self.profile, 'language': 'en', 'start_date': day, 'end_date': (today_shanghai()+timedelta(days=6)).isoformat(),
                'weekly_hours': 2}
        generated = {'summary': 'A short training plan', 'weeks': [{'title': 'Foundation',
            'tasks': [{'title': 'Practice', 'deliverable': 'Submit a result', 'hours': 1,
                       'resource_ids': ['official']}]}]}
        with patch('backend.main.deepseek', new=AsyncMock(return_value=json.dumps(generated))) as model:
            result = self.client.post('/api/plan?mode=ai&contest_id=cumcm', json=body)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertIn('Write all generated summary', model.call_args.args[0][1]['content'])
        self.assertIn('用简洁英文回复', model.call_args.args[0][0]['content'])


if __name__ == '__main__':
    unittest.main()

