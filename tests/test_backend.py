"""Integraciniai testai: vykdomi su tikru Flask ir laikina DB, ne vartotojo DB."""
import importlib.util
import shutil
import tempfile
import unittest
from pathlib import Path


class BackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        path = Path(cls.tmp.name) / 'app3.py'
        shutil.copyfile(Path(__file__).resolve().parents[1] / 'backend/app3.py', path)
        spec = importlib.util.spec_from_file_location('test_app3', path)
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)
        cls.client = cls.module.app.test_client()

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def call(self, method, path, status, body=None, token=None):
        kwargs = {'headers': {'Authorization': 'Bearer ' + token} if token else {}}
        if body is not None:
            kwargs['json'] = body
        response = self.client.open(path, method=method, **kwargs)
        self.assertEqual(response.status_code, status, response.get_data(as_text=True))
        return response.get_json() if status != 204 else None

    def test_auth_and_hierarchy(self):
        user = {'username':'tester','name':'Test','surname':'User','mail':'test@example.test','password':'Strong-test-123'}
        self.call('POST','/register',201,user)
        self.call('POST','/register',409,user)
        self.call('GET','/users/tester/servers',401)
        pair = self.call('POST','/login',200,{'username':'tester','password':user['password']})
        access = pair['access_token']
        self.call('GET','/users',403,token=access)
        self.call('GET','/users/other/servers',403,token=access)
        servers = '/users/tester/servers'
        server = self.call('POST',servers,201,{'ip':'192.0.2.1'},access)
        self.assertEqual(self.call('GET',servers+'?ip=192.0&page=1&per_page=5',200,token=access)['pagination']['total_items'],1)
        self.call('GET',server['_links']['self'],200,token=access)
        server = self.call('PUT',server['_links']['self'],200,{'ip':'192.0.2.2'},access)
        app = self.call('POST',server['_links']['apps'],201,{'name':'nginx','version':'1'},access)
        self.call('GET',server['_links']['apps'],200,token=access)
        self.call('GET',app['_links']['self'],200,token=access)
        app = self.call('PATCH',app['_links']['self'],200,{'version':'2'},access)
        res = self.call('POST',app['_links']['resources'],201,{'name':'cpu_usage','value':42,'datetime':'2026-01-01 10:00:00'},access)
        self.call('GET',app['_links']['resources']+'?min_value=40',200,token=access)
        self.call('GET',res['_links']['self'],200,token=access)
        self.call('PUT',res['_links']['self'],200,{'name':'ram_usage','value':20,'datetime':'2026-01-01 10:00:00'},access)
        self.call('DELETE',server['_links']['self'],409,token=access)
        self.call('DELETE',res['_links']['self'],204,token=access)
        self.call('DELETE',app['_links']['self'],204,token=access)
        self.call('DELETE',server['_links']['self'],204,token=access)
        rotated = self.call('POST','/refresh',200,{'refresh_token':pair['refresh_token']})
        self.call('POST','/refresh',401,{'refresh_token':pair['refresh_token']})
        self.call('POST','/logout',204,{'refresh_token':rotated['refresh_token']})
        self.call('GET',servers,401,token=rotated['access_token'])

    def test_admin_and_openapi(self):
        with self.module.db_session() as db:
            self.module.create_item(db,'users',{'username':'admin-test','role':'admin','name':'Admin','surname':'Test','mail':'admin@example.test','password':'Strong-test-123'})
        pair = self.call('POST','/login',200,{'username':'admin-test','password':'Strong-test-123'})
        token=pair['access_token']
        self.call('GET','/dashboard',200,token=token)
        self.call('GET','/users',200,token=token)
        created=self.call('POST','/users',201,{'username':'admin-created','role':'user','name':'A','surname':'B','mail':'created@example.test','password':'Strong-test-123'},token)
        self.call('PATCH',created['_links']['self'],200,{'name':'Changed'},token)
        self.call('DELETE',created['_links']['self'],204,token=token)
        self.call('POST','/logout-all',204,token=token)
        self.call('GET','/dashboard',401,token=token)
        self.assertIn('/refresh',self.call('GET','/openapi.json',200)['paths'])

if __name__ == '__main__':
    unittest.main()
